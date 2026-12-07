"""Reproducible DE/CE market-frequency screening without frequency slopes.

No fetch, interpolation, lag search or parameter optimization. Only local inputs.
"""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from collections import defaultdict
import json, csv, hashlib
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter

HERE = Path(__file__).resolve().parent
DATA = HERE.parents[1] / 'editor/web/public/lokal'
TZ = ZoneInfo('Europe/Berlin')
PERIODS = [
    ('Juli 2025', '2025-06-30T22:00Z', '2025-07-31T22:00Z'),
    ('Oktober 2025', '2025-09-30T22:00Z', '2025-10-31T23:00Z'),
    ('Juli 2026', '2026-06-30T22:00Z', '2026-07-31T22:00Z'),
    ('Oktober 2026', '2026-09-30T22:00Z', '2026-10-30T22:00Z'),
    ('Bonn November 2026', '2026-11-08T23:00Z', '2026-11-15T23:00Z'),
]
DE = ['last','solar','onshore','offshore','preis','erdgas','kohle','biomasse',
      'pumpspeicher','gas-kohle-biogas','synchron-anteil','thermisch-anteil',
      'umrichter-anteil','rebap','rebap-over','nrv-op','nrv-qs']
CE = sorted(p.stem for p in DATA.glob('ce-*.json') if p.stem not in
            ['ce-last-erzeugungsgebiete', 'ce-last-meldende-gebiete'])
DOCS, RAW, HASHES = {}, {}, {}
for key in DE + CE + ['freq']:
    content = (DATA/(key+'.json')).read_bytes()
    HASHES[key] = hashlib.sha256(content).hexdigest()
    DOCS[key] = json.loads(content)
    RAW[key] = {int(datetime.fromisoformat(t).timestamp()): float(v)
                for t,v in DOCS[key]['data'].items()
                if isinstance(v,(int,float)) and np.isfinite(v)}

def corr(a,b):
    if len(a) < 100: return None
    a=a-a.mean(); b=b-b.mean()
    den=np.linalg.norm(a)*np.linalg.norm(b)
    return float(a@b/den) if den>1e-12 else None

def residual(a,g):
    count=np.bincount(g); total=np.bincount(g,weights=a)
    return a-total[g]/count[g]

def two_way_residual(a,slots,days):
    # Alternating projections handle gaps and unequal observations per date/slot.
    _,di=np.unique(days,return_inverse=True)
    r=a.copy()
    for _ in range(100):
        prev=r.copy(); r=residual(residual(r,slots),di)
        if np.max(np.abs(r-prev))<1e-10: break
    return r

def variants(a):
    # A missing quarter stays missing; rolling windows require all four quarters.
    stack=np.stack([np.r_[np.full(i,np.nan),a[:len(a)-i]] if i else a for i in range(4)])
    good=np.isfinite(stack).all(axis=0)
    prev=np.r_[np.nan,a[:-1]]
    return {'Wert':a, 'Betrag':np.abs(a), 'Differenz':a-prev,
            'Betrag der Differenz':np.abs(a-prev),
            'Mittel 1 h':np.where(good,np.mean(stack,axis=0),np.nan),
            'Minimum 1 h':np.where(good,np.min(stack,axis=0),np.nan),
            'Maximum 1 h':np.where(good,np.max(stack,axis=0),np.nan)}

def bootstrap(a,b,g,days,reps=1000):
    """Resample complete dates, refit clock profile; no iid point confidence claim."""
    _,di=np.unique(days,return_inverse=True); nd=int(di.max())+1
    stats=np.zeros((6,nd,96))
    for k,v in enumerate((np.ones(len(a)),a,b,a*a,b*b,a*b)):
        np.add.at(stats[k],(di,g),v)
    rng=np.random.default_rng(20261207)
    weights=rng.multinomial(nd,np.full(nd,1/nd),size=reps)
    n,sx,sy,sxx,syy,sxy=np.einsum('bd,kds->kbs',weights,stats)
    safe=np.where(n>0,n,1)
    cross=(sxy-sx*sy/safe).sum(axis=1)
    den=np.sqrt((sxx-sx*sx/safe).sum(axis=1)*(syy-sy*sy/safe).sum(axis=1))
    vals=np.divide(cross,den,out=np.full(reps,np.nan),where=den>0)
    return np.nanquantile(vals,[.025,.975]).tolist()

ROWS=[]; PERIOD_DATA={}
for period,start,end in PERIODS:
    lo,hi=[int(datetime.fromisoformat(t).timestamp()) for t in (start,end)]
    idx=np.arange(lo,hi,900)
    local=[datetime.fromtimestamp(int(t),TZ) for t in idx]
    slots=np.array([t.hour*4+t.minute//15 for t in local])
    quarter=slots%4
    days=np.array([t.date().isoformat() for t in local])
    daytime=(slots>=24)&(slots<80)
    def align(key): return np.array([RAW[key].get(int(t),np.nan) for t in idx])
    markets={key:align(key) for key in DE+CE}
    markets['de-wind']=markets['onshore']+markets['offshore']
    markets['de-wind-pv']=markets['de-wind']+markets['solar']
    markets['de-residuallast']=markets['last']-markets['de-wind-pv']
    markets['de-pv-lastanteil']=100*markets['solar']/markets['last']
    markets['de-wind-pv-lastanteil']=100*markets['de-wind-pv']/markets['last']
    markets['de-rebap-preisspread']=markets['rebap']-markets['preis']
    # Use actual minute means, not cached 15-minute slopes or single samples.
    minute=np.array([[RAW['freq'].get(int(t+60*j),np.nan) for j in range(15)] for t in idx])
    complete=np.isfinite(minute).all(axis=1)
    f=np.mean(minute,axis=1)-50
    x15=np.arange(15)-7
    center=minute-np.mean(minute,axis=1,keepdims=True)
    ramp15=(center@x15)/(x15@x15)
    e15=center-ramp15[:,None]*x15
    # Remove each UTC hour's intercept and linear trend from its 60 minute means.
    detrended=np.full_like(minute,np.nan)
    for hour in np.unique(idx//3600):
        positions=np.where(idx//3600==hour)[0]
        if len(positions)!=4 or not complete[positions].all(): continue
        v=minute[positions].ravel(); x=np.arange(60)-29.5
        slope=x@(v-v.mean())/(x@x)
        e=v-v.mean()-slope*x
        assert abs(e.mean())<1e-12 and abs(x@e)<1e-9
        detrended[positions]=e.reshape(4,15)
    freq={
        'Frequenzniveau':f*1000,
        'Betrag mittlere Abweichung':np.abs(f)*1000,
        'Mittlerer Abweichungsbetrag':np.mean(np.abs(minute-50),axis=1)*1000,
        'Frequenzstreuung':np.std(minute,axis=1)*1000,
        'Frequenzspannweite':np.ptp(minute,axis=1)*1000,
        'Niveau ohne Stundenrampe':np.mean(detrended,axis=1)*1000,
        'Unruhe ohne Stundenrampe':np.sqrt(np.mean(detrended**2,axis=1))*1000,
        'Unruhe ohne Viertelstundenrampe':np.sqrt(np.mean(e15**2,axis=1))*1000,
    }
    for a in freq.values(): a[~complete]=np.nan
    transformed={}
    for key,a in markets.items():
        for op,v in variants(a).items(): transformed[(key,op)]=v
    PERIOD_DATA[period]=(idx,slots,days,transformed,freq,daytime)
    for (key,op),a in transformed.items():
        pv=any(s in key for s in ['solar','pv','residuallast','umrichter'])
        for fn,b in freq.items():
            valid=np.isfinite(a)&np.isfinite(b)&(daytime if pv else True)
            if valid.sum()<200: continue
            av,bv=a[valid],b[valid]
            raw=corr(av,bv)
            if raw is None: continue
            clean=corr(residual(av,slots[valid]),residual(bv,slots[valid]))
            if clean is None: continue
            # Main October clock is imported as fixed UTC+02; rerun before DST switch.
            before_dst=valid & (idx<int(datetime.fromisoformat('2026-10-24T22:00Z').timestamp()))
            sensitivity=None
            if period=='Oktober 2026' and before_dst.sum()>=200:
                s=slots[before_dst]
                sensitivity=corr(residual(a[before_dst],s),residual(b[before_dst],s))
            ROWS.append(dict(period=period,region='CE' if key.startswith('ce-') else 'DE',
                key=key,operator=op,frequency=fn,pv_06_20=pv,n=int(valid.sum()),
                days=int(len(np.unique(days[valid]))),r_raw=raw,
                r_no_hour_pattern=corr(residual(av,quarter[valid]),residual(bv,quarter[valid])),
                r_within_day=corr(two_way_residual(av,slots[valid],days[valid]),two_way_residual(bv,slots[valid],days[valid])),
                r_clean=clean,r_before_dst=sensitivity))
    print(period,len(ROWS),'rows',flush=True)

groups=defaultdict(list)
for r in ROWS: groups[(r['key'],r['operator'],r['frequency'])].append(r)
ranking=[]
for pair,rs in groups.items():
    months=[r for r in rs if not r['period'].startswith('Bonn')]
    if len(months)!=4: continue
    vals=[r['r_clean'] for r in months]
    same=all(v>0 for v in vals) or all(v<0 for v in vals)
    # Conservatively rank the weakest of all four months, without pooling.
    score=min(map(abs,vals)) if same else 0
    ranking.append(dict(pair=list(pair),region=months[0]['region'],score=score,
                        same_sign=same,periods=rs))
ranking.sort(key=lambda r:r['score'],reverse=True)

# Select diverse leading pairs per region; don't fill the report with min/max duplicates.
selected=[]
for region in ['DE','CE']:
    seen=set()
    for row in ranking:
        key,op,fn=row['pair']
        if row['region']!=region or (key,fn) in seen: continue
        selected.append(row); seen.add((key,fn))
        if len(seen)==5: break
    # Include the strongest candidate under explicit removal of every 15-minute ramp.
    selected.append(next(r for r in ranking if r['region']==region and r['pair'][2]=='Unruhe ohne Viertelstundenrampe'))
for row in selected:
    key,op,fn=row['pair']
    for r in row['periods']:
        idx,slots,days,ms,fs,daytime=PERIOD_DATA[r['period']]
        a,b=ms[(key,op)],fs[fn]
        valid=np.isfinite(a)&np.isfinite(b)&(daytime if r['pv_06_20'] else True)
        r['day_bootstrap_95pct']=bootstrap(a[valid],b[valid],slots[valid],days[valid])

def title(key):
    derived={'de-wind':'DE · Wind','de-wind-pv':'DE · Wind und PV',
        'de-residuallast':'DE · Residuallast','de-pv-lastanteil':'DE · PV / Last',
        'de-wind-pv-lastanteil':'DE · Wind und PV / Last','de-rebap-preisspread':'DE · reBAP minus Day-Ahead'}
    return derived.get(key,DOCS.get(key,{}).get('title',key))
fmt=lambda x:format(x,'.5g').replace('.',',')
for name,value in [('ergebnisse',ROWS),('ranking',ranking),('auswahl',selected)]:
    (HERE/(name+'.json')).write_text(json.dumps(value,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
with (HERE/'ergebnisse.csv').open('w',encoding='utf-8-sig',newline='') as file:
    writer=csv.DictWriter(file,fieldnames=list(dict.fromkeys(k for row in ROWS for k in row))); writer.writeheader(); writer.writerows(ROWS)
(HERE/'provenienz.json').write_text(json.dumps(dict(inputs_sha256=HASHES,
    periods=PERIODS,frequency_slopes_used=False,frequency_differences_used=False,
    region_exclusions=['Turkey','Ukraine','North Africa'],
    minute_means_required_per_quarter=15,bootstrap_replicates=1000,
    timezone='Europe/Berlin',min_pairs=200),indent=2)+'\n',encoding='utf-8')

fig,ax=plt.subplots(figsize=(11,5.8),layout='constrained')
display_pairs=[('nrv-op','Differenz','Frequenzniveau'),
    ('nrv-op','Differenz','Niveau ohne Stundenrampe'),
    ('pumpspeicher','Betrag der Differenz','Unruhe ohne Viertelstundenrampe'),
    ('ce-bilanzsaldo','Differenz','Frequenzniveau'),
    ('ce-bilanzsaldo','Differenz','Niveau ohne Stundenrampe'),
    ('ce-pumpspeicher','Betrag der Differenz','Unruhe ohne Viertelstundenrampe')]
subset=[next(r for r in selected if tuple(r['pair'])==pair) for pair in display_pairs]
labels=['DE · Δ NRV-Saldo ↔ Frequenzniveau',
    'DE · Δ NRV-Saldo ↔ Frequenzniveau\nohne individuelle Stundenrampe',
    'DE · |Δ Pumpspeicher| ↔ Frequenzunruhe\nohne individuelle Viertelstundenrampe',
    'CE · Δ gemeldeter Bilanzsaldo ↔ Frequenzniveau',
    'CE · Δ gemeldeter Bilanzsaldo ↔ Frequenzniveau\nohne individuelle Stundenrampe',
    'CE · |Δ Pumpspeicher| ↔ Frequenzunruhe\nohne individuelle Viertelstundenrampe']
matrix=np.array([[p['r_clean'] for p in r['periods'] if not p['period'].startswith('Bonn')] for r in subset])
im=ax.imshow(matrix,cmap='RdBu_r',vmin=-.4,vmax=.4,aspect='auto')
ax.set_yticks(range(len(subset)),labels,fontsize=9)
ax.set_xticks(range(4),['Juli 2025','Oktober 2025','Juli 2026','Oktober 2026'])
ax.axhline(2.5,color='white',lw=4)
for (y,x),v in np.ndenumerate(matrix):
    ax.text(x,y,fmt(v),ha='center',va='center',fontsize=10,color='white' if abs(v)>.26 else '#222')
fig.colorbar(im,ax=ax,shrink=.8,label='Pearson-r · Tagesprofil beider Reihen entfernt',format=FuncFormatter(lambda x,p:fmt(x)))
fig.suptitle('Marktdaten und Frequenz · Kontrolle wiederkehrender Rampen',ha='left',x=.01,fontsize=14)
fig.savefig(HERE/'vergleich.png',dpi=180); fig.savefig(HERE/'vergleich.svg'); plt.close(fig)
# Four-month scatter figures for the best DE/CE level candidates.
for region in ['DE','CE']:
    row=next(r for r in selected if r['region']==region)
    key,op,fn=row['pair']
    fig,axes=plt.subplots(2,2,figsize=(11,8),layout='constrained')
    for ax,(period,_,_) in zip(axes.flat,PERIODS[:4]):
        idx,slots,days,ms,fs,daytime=PERIOD_DATA[period]
        a,b=ms[(key,op)],fs[fn]
        ok=np.isfinite(a)&np.isfinite(b)&(daytime if row['periods'][0]['pv_06_20'] else True)
        a=residual(a[ok],slots[ok]);b=residual(b[ok],slots[ok])
        ax.hexbin(a,b,gridsize=35,mincnt=1,cmap='Blues',linewidths=0)
        m,c=np.polyfit(a,b,1);xx=np.array([a.min(),a.max()]);ax.plot(xx,m*xx+c,color='#a35b3f',lw=1.5)
        ax.set_title(period+' · r = '+fmt(corr(a,b)),loc='left',fontsize=11)
        ax.set_xlabel(op+' · '+title(key)+'\nAbweichung vom Tagesprofil',fontsize=9)
        ax.set_ylabel(fn+' (mHz)\nAbweichung vom Tagesprofil',fontsize=9)
        ax.spines[['top','right']].set_visible(False)
        ax.xaxis.set_major_formatter(FuncFormatter(lambda x,p:fmt(x)))
        ax.yaxis.set_major_formatter(FuncFormatter(lambda x,p:fmt(x)))
    fig.suptitle(region+' · stärkster konsistenter Kandidat',x=.01,ha='left',fontsize=15)
    fig.savefig(HERE/(region.lower()+'_punkte.png'),dpi=160);plt.close(fig)

lines=['# Frequenz und Markt: erneute Suche ohne Steigungsgrößen','',
    f'{len(ROWS):,} Monats-/Wochenberechnungen; {len(ranking):,} über alle vier Monate auswertbare Paare. '.replace(',','.')+
    f'{len(DE)+len(CE)+6} Marktquellen einschließlich sechs fest definierter Summen/Anteile; '
    'sieben feste Marktoperatoren × acht Frequenzgrößen. Keine Markt-Markt-Paare.','',
    '**Kein Paar erreicht nach Tagesprofilbereinigung in allen vier Monaten |r| ≥ 0,3 bei gleichem Vorzeichen.** '
    'Am beständigsten sind Änderungen des deutschen NRV-Saldos bzw. des europäischen gemeldeten Bilanzsaldos gegenüber dem Frequenzniveau. '
    'Nach Entfernung der individuellen Stundenrampen bleiben diese Beziehungen erhalten, aber moderat. '
    'Bilanz- und Regelgrößen reagieren selbst auf den Netzzustand; daraus folgt kein unabhängiger kausaler Einfluss auf die Frequenz.','',
    '## Methode','',
    'Nur lokale Daten. Gleichzeitige feste 15-Minuten-Intervalle, jeweils Mittel aus allen 15 vorhandenen Frequenz-Minutenmitteln. '
    'Keine Frequenzsteigungen, Frequenzdifferenzen oder gespeicherten Blocksteigungen. '
    'Marktoperatoren: Wert, Betrag, Rückwärtsdifferenz, Betrag der Differenz, Mittel/Minimum/Maximum eines einzigen festen Stundenfensters (vier vollständige Viertelstunden). '
    'Marktdifferenzen vergleichen benachbarte Intervalle, sind keine OLS-Steigungen. Keine Fenster-, Schwellen- oder Lagoptimierung.','',
    'Für jedes Paar und jeden Monat wird von BEIDEN Reihen das mittlere lokale Tagesprofil (96 Viertelstundenpositionen) abgezogen. '
    'Zusätzlich ausgewiesene Stundenkontrolle entfernt die vier Positionen innerhalb der Stunde. '
    'Frequenzniveau, absoluter Mittelwert, mittlerer Betrag, Streuung und Spannweite werden aus Minutenmitteln berechnet. '
    'Für zwei zusätzliche Frequenzgrößen wird aus JEDER vollständigen Stunde der individuelle lineare Trend samt Mittelwert entfernt; '
    'anschließend werden die verbleibenden Viertelstundenmittel bzw. RMS-Werte gebildet. '
    'Eine weitere Unruhegröße entfernt die individuelle Gerade separat in jeder Viertelstunde. '
    '`r_within_day` entfernt zusätzlich zum Tagesprofil die individuellen Tagesmittel beider Reihen (iterierte Zwei-Wege-Bereinigung bei Lücken). '
    'Dieser strenge Kontrollschritt entfernt auch echte langsame Netzsignale. Nichtlineare oder täglich wechselnde Fahrplanrampen sind damit nicht vollständig ausgeschlossen.','',
    'PV-haltige Quellen (einschließlich Residuallast/Umrichteranteil) beschränken beide Seiten auf 06:00 ≤ Europe/Berlin < 20:00. '
    'Keine Interpolation fehlender Werte. Gröbere europäische Originalintervalle sind bereits als konstante Intervallwerte hinterlegt; zusätzliche Viertelstunden sind keine unabhängigen Messungen.','',
    'Ranking: kleinstes absolutes bereinigtes r der vier Monate bei gleichem Vorzeichen, keine gepoolte Korrelation. '
    'Bonn November ist eine zusätzliche einwöchige Kontrolle, kein gleichwertiger voller Vergleichsmonat. '
    'Die Auswahl zeigt pro Region fünf verschiedene führende Quell-/Frequenz-Paare sowie den stärksten Kandidaten nach individueller Viertelstundenbereinigung; verwandte Größen sind nicht unabhängig.','',
    '## Führende Kandidaten','',
    '| Region / Markt | Operator | Frequenzgröße | Jul 25 | Okt 25 | Jul 26 | Okt 26 | Bonn Nov |',
    '|---|---|---|---:|---:|---:|---:|---:|']
for row in selected:
    values={r['period']:r['r_clean'] for r in row['periods']}
    key,op,fn=row['pair']
    label=title(key)
    if not label.startswith(row['region']+' · '):label=row['region']+' · '+label
    lines.append('| '+' | '.join([label,op,fn]+[fmt(values[p]) if p in values else '–' for p,_,_ in PERIODS])+' |')
pvbest=next(r for r in ranking if any(s in r['pair'][0] for s in ['solar','pv']))
single=max((r for r in ROWS if not r['period'].startswith('Bonn')),key=lambda r:abs(r['r_clean']))
lines+=['','## PV und Einzelmonate','',
    'Beständigstes PV-haltiges Paar: '+title(pvbest['pair'][0])+' · '+pvbest['pair'][1]+' gegen '+pvbest['pair'][2]+'. '
    'Bereinigte Monatswerte: '+', '.join(fmt(p['r_clean']) for p in pvbest['periods'][:4])+'. '
    'Damit kein über alle vier Monate starker PV-Befund.','',
    'Höchster absoluter Einzelmonatswert: '+single['period']+' · '+title(single['key'])+' · '+single['operator']+' gegen '+single['frequency']+
    ', r = '+fmt(single['r_clean'])+'. Ein Einzelmonat wird nicht als replizierter Zusammenhang bewertet.']
check=HERE/'ce_ohne_de.json'
if check.exists():
    checks=json.loads(check.read_text(encoding='utf-8'))['rows']
    lines+=['','## Europa ohne deutschen Anteil','',
        'Zur Kontrolle wird der deutsche A86/A19-Bilanzsaldo aus denselben vier Regelzonen und derselben Definition wie in der CE-Summe subtrahiert; '
        'der betriebliche NRV wird dafür ausdrücklich nicht als Ersatz verwendet. Alle drei Varianten werden auf identischen Zeitpunkten verglichen. '
        'Die CE-Bilanzsumme deckt 19 gemeldete Gebiete ab, nicht das vollständige physikalische Verbundnetz.','',
        '| CE ohne Deutschland | Jul 25 | Okt 25 | Jul 26 | Okt 26 | Bonn Nov |',
        '|---|---:|---:|---:|---:|---:|']
    for metric,label in [('r_clean','Δ Bilanzsaldo ↔ Frequenzniveau'),('r_clean_no_hour_ramp','zusätzlich individuelle Stundenrampe entfernt')]:
        lines.append('| '+label+' | '+' | '.join(fmt(r[metric]) for r in checks if r['balance']=='CE ohne Deutschland')+' |')
    lines+=['','Der europäische Zusammenhang ist damit nicht ausschließlich eine Wiederholung des deutschen Signals. '
        'Ohne Deutschland und nach Stundenrampenbereinigung ist er jedoch deutlich schwächer. '
        'Reproduktion: `.venv\\Scripts\\python.exe analysis\\ohne_rampen\\ce_ohne_de.py`; '
        '`--prepare-input` rekonstruiert den mitgelieferten normierten deutschen Eingang aus dem vorhandenen lokalen Abrufcache.']
lines+=['','## Unsicherheit und Grenzen','',
    'Die JSON-Auswahl enthält 95%-Intervalle eines Tages-Blockbootstraps (1.000 Wiederholungen, Tagesprofile dabei jedes Mal neu angepasst). '
    'Das berücksichtigt die Abhängigkeit innerhalb eines Tages, aber keine längerfristige Autokorrelation oder Auswahlverzerrung durch die Suche. '
    'Alle Ergebnisse sind explorativ; auch gleichgerichtete Monatswerte sind kein Kausalnachweis.','',
    'Oktober 2026: Die Fluke-Gerätezeit wurde mit festem UTC+02 importiert; der tatsächliche Zeitbezug nach der Zeitumstellung ist ungeklärt. '
    'Deshalb enthält jede Oktober-Zeile zusätzlich eine Sensitivität nur bis einschließlich 24. Oktober. '
    'Europäische Quellen sind verfügbare Meldesummen, nicht überall vollständige physikalische Verbundnetzwerte; Türkei, Ukraine und Nordafrika bleiben ausgeschlossen. '
    'Preisreihen sind gewichtete Preisindizes und keine Preissummen. CE-Bilanzsaldo ist kein direktes gesamteuropäisches Pendant zum deutschen NRV.','',
    '## Dateien','',
    '`ergebnisse.csv/json`: sämtliche Berechnungen inklusive Roh-r, Stundenkontrolle, Tagesprofilkontrolle, Stichprobengröße und DST-Sensitivität. '
    '`ranking.json`: vollständige Viermonatsrangfolge. `auswahl.json`: diverse Spitzengruppe mit Tages-Blockbootstrap. '
    '`provenienz.json`: SHA-256 der verwendeten Daten und Einstellungen. '
    '`vergleich.png/svg`, `de_punkte.png`, `ce_punkte.png`: Grafiken.','',
    'Reproduktion ab Projektwurzel: `.venv\\Scripts\\python.exe analysis\\ohne_rampen\\suche.py`.']
lines+=['','Die Frequenzkennzahlen beruhen auf Minutenmitteln; Schwankungen unterhalb einer Minute werden damit nicht erfasst. '
    'Die X-Achsen der Streudiagramme zeigen Änderungen der Bilanz-/NRV-Leistung in MW, die Y-Achsen Frequenzabweichungen in mHz. '
    'Validierung: `pruefen.py` vergleicht alle verwendeten Zeitabschnitte mit den bereits versionierten GUI-Daten und berechnet den europäischen Hauptbefund unabhängig nach. '
    'Ergebnisse stehen in `pruefung.json`.']
(HERE/'BERICHT.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
print(json.dumps(dict(calculations=len(ROWS),four_month_pairs=len(ranking),
    strong_all_four=sum(r['score']>=.3 for r in ranking),
    best=[dict(region=r['region'],pair=r['pair'],score=r['score'],r=[p['r_clean'] for p in r['periods']]) for r in selected]),ensure_ascii=True),flush=True)
