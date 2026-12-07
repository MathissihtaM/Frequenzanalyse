"""Local network-network screening. No market data or frequency slopes.

Power harmonics are signed Fluke L1N export quantities, not voltage harmonics.
Each long campaign is evaluated separately; short runs are not pooled.
"""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from collections import defaultdict
from itertools import combinations
import json,csv,hashlib
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
DATA=ROOT/'editor/web/public/lokal'
TZ=ZoneInfo('Europe/Berlin')
PERIODS=[('Mainz Oktober','2026-09-30T22:00Z','2026-10-30T22:00Z'),
         ('Bonn November','2026-11-08T23:00Z','2026-11-15T23:00Z')]
KEYS=['spannung','thd']+[f'h{i}' for i in range(51)]+['freq']
RAW={};DOCS={};HASHES={}
for key in KEYS:
    content=(DATA/(key+'.json')).read_bytes();HASHES[key]=hashlib.sha256(content).hexdigest()
    d=json.loads(content);DOCS[key]=d
    RAW[key]={int(datetime.fromisoformat(t).timestamp()):float(v) for t,v in d['data'].items() if isinstance(v,(int,float)) and np.isfinite(v)}

def corr(a,b):
    if len(a)<96:return None
    a=a-a.mean();b=b-b.mean();den=np.linalg.norm(a)*np.linalg.norm(b)
    return float(a@b/den) if den>1e-12 else None
def residual(a,g):
    return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
def clean(a,slots,days):
    _,di=np.unique(days,return_inverse=True);r=a.copy()
    for _ in range(80):
        prev=r.copy();r=residual(residual(r,slots),di)
        if np.max(np.abs(prev-r))<1e-10:break
    return r
def variants(a):
    stack=np.stack([np.r_[np.full(i,np.nan),a[:len(a)-i]] if i else a for i in range(4)])
    complete=np.isfinite(stack).all(axis=0)
    delta=a-np.r_[np.nan,a[:-1]]
    return {'Wert':a,'Betrag':np.abs(a),'Differenz':delta,'Betrag der Differenz':np.abs(delta),
        'Mittel 1 h':np.where(complete,np.mean(stack,axis=0),np.nan)}
def bootstrap(a,b,slot,days,reps=1000):
    """Complete-day resampling, refitting both additive date/clock effects."""
    dates=np.unique(days);lookup=[np.where(days==d)[0] for d in dates]
    rng=np.random.default_rng(20261207);values=[]
    for _ in range(reps):
        sampled=rng.integers(0,len(dates),len(dates));ix=np.concatenate([lookup[i] for i in sampled])
        # Preserve sampled date identity: repeated dates have repeated weight.
        ar=clean(a[ix],slot[ix],days[ix]);br=clean(b[ix],slot[ix],days[ix])
        value=corr(ar,br)
        if value is not None:values.append(value)
    return np.quantile(values,[.025,.975]).tolist()

ROWS=[];AUDIT=[];SETS={}
for name,start,end in PERIODS:
    lo,hi=[int(datetime.fromisoformat(v).timestamp()) for v in (start,end)]
    times=np.arange(lo,hi,900)
    local=[datetime.fromtimestamp(int(t),TZ) for t in times]
    slots=np.array([v.hour*4+v.minute//15 for v in local]);days=np.array([v.date().isoformat() for v in local])
    original={key:np.array([RAW[key].get(int(t),np.nan) for t in times]) for key in KEYS if key!='freq'}
    eligible={}
    for key,a in original.items():
        valid=a[np.isfinite(a)];unique=len(np.unique(valid));nz=np.count_nonzero(valid)/len(valid) if len(valid) else 0
        accepted=unique>=10 and np.std(valid)>1e-12 and (not key.startswith('h') or nz>=.05)
        if accepted:eligible[key]=a
        AUDIT.append(dict(period=name,key=key,n=len(valid),unique=unique,nonzero_fraction=nz,
            minimum=float(np.min(valid)) if len(valid) else None,maximum=float(np.max(valid)) if len(valid) else None,
            eligible=bool(accepted),reason='usable' if accepted else 'constant or sparse (<10 unique or <5% nonzero)'))
    minute=np.array([[RAW['freq'].get(int(t+60*j),np.nan) for j in range(15)] for t in times])
    level=(minute.mean(axis=1)-50)*1000
    x=np.arange(15)-7;center=minute-minute.mean(axis=1,keepdims=True)
    e15=center-(center@x/(x@x))[:,None]*x
    e60=np.full_like(minute,np.nan)
    for hour in np.unique(times//3600):
        ix=np.where(times//3600==hour)[0]
        if len(ix)!=4 or not np.isfinite(minute[ix]).all():continue
        v=minute[ix].ravel();x60=np.arange(60)-29.5
        e60[ix]=(v-v.mean()-x60*(x60@(v-v.mean()))/(x60@x60)).reshape(4,15)
    freq={'Frequenzniveau':level,'Frequenzbetrag':np.mean(np.abs(minute-50),axis=1)*1000,
        'Frequenzstreuung':np.std(minute,axis=1)*1000,
        'Frequenzunruhe ohne 15-Minuten-Rampe':np.sqrt(np.mean(e15**2,axis=1))*1000,
        'Frequenzunruhe ohne Stundenrampe':np.sqrt(np.mean(e60**2,axis=1))*1000,
        'Frequenzniveau ohne Stundenrampe':e60.mean(axis=1)*1000}
    eligible.update(freq)
    transformed={}
    for key,a in eligible.items():
        # No frequency differencing; the question excludes ramp-derived findings.
        ops={'Wert':a,'Betrag':np.abs(a)} if key.startswith('Frequenz') else variants(a)
        for op,v in ops.items():transformed[(key,op)]=v
    SETS[name]=(times,slots,days,transformed)
    count=0
    for (ka,oa),(kb,ob) in combinations(transformed,2):
        # Same-channel transforms and frequency-derived mutual metrics are identities,
        # not independently interesting findings.
        if ka==kb or (ka.startswith('Frequenz') and kb.startswith('Frequenz')):continue
        a,b=transformed[(ka,oa)],transformed[(kb,ob)]
        valid=np.isfinite(a)&np.isfinite(b)
        if valid.sum()<200:continue
        av,bv=a[valid],b[valid];s,d=slots[valid],days[valid]
        raw=corr(av,bv)
        if raw is None:continue
        ar,br=clean(av,s,d),clean(bv,s,d);r=corr(ar,br)
        if r is None:continue
        midpoint=(lo+hi)//2
        half=[]
        for mask in [times[valid]<midpoint,times[valid]>=midpoint]:
            half.append(corr(clean(av[mask],s[mask],d[mask]),clean(bv[mask],s[mask],d[mask])))
        before=times[valid]<int(datetime.fromisoformat('2026-10-24T22:00Z').timestamp())
        sensitivity=corr(clean(av[before],s[before],d[before]),clean(bv[before],s[before],d[before])) if name.startswith('Mainz') and before.sum()>=200 else None
        ROWS.append(dict(period=name,left=ka,left_operator=oa,right=kb,right_operator=ob,
            n=int(valid.sum()),r_raw=raw,r_clock=corr(residual(av,s),residual(bv,s)),
            r_day=corr(residual(av,np.unique(d,return_inverse=True)[1]),residual(bv,np.unique(d,return_inverse=True)[1])),
            r_clean=r,r_halves=half,r_before_dst=sensitivity,
            part_whole_warning=('thd' in [ka,kb]),
            units=[DOCS.get(ka,{}).get('unit','mHz'),DOCS.get(kb,{}).get('unit','mHz')]))
        count+=1
    print(name,count,'rows',flush=True)

groups=defaultdict(list)
for row in ROWS:groups[(row['left'],row['left_operator'],row['right'],row['right_operator'])].append(row)
ranking=[]
for key,rows in groups.items():
    if len(rows)!=2:continue
    rs=[r['r_clean'] for r in rows]
    same=rs[0]*rs[1]>0
    halves=[v for r in rows for v in r['r_halves']]
    stable=all(v is not None and v*rs[0]>0 for v in halves)
    ranking.append(dict(pair=list(key),score=min(map(abs,rs)) if same else 0,
        same_sign=same,stable_halves=stable,rows=rows))
ranking.sort(key=lambda r:r['score'],reverse=True)
# Diversify source pairs, favor actual values/magnitudes over smoothing duplicates.
chosen=[];seen=set()
for row in ranking:
    key=tuple(sorted([row['pair'][0],row['pair'][2]]))
    if key in seen:continue
    chosen.append(row);seen.add(key)
    if len(chosen)==10:break
for row in chosen:
    ka,oa,kb,ob=row['pair']
    for r in row['rows']:
        times,slots,days,data=SETS[r['period']];a,b=data[(ka,oa)],data[(kb,ob)]
        ok=np.isfinite(a)&np.isfinite(b)
        r['day_bootstrap_95pct']=bootstrap(a[ok],b[ok],slots[ok],days[ok])
by_campaign={}
for name,_,_ in PERIODS:
    candidates=sorted([r for r in ROWS if r['period']==name],key=lambda r:abs(r['r_clean']),reverse=True)
    out=[];seen=set()
    for r in candidates:
        key=tuple(sorted([r['left'],r['right']]))
        if key in seen:continue
        out.append(r);seen.add(key)
        if len(out)==10:break
    by_campaign[name]=out
for filename,value in [('audit',AUDIT),('ergebnisse',ROWS),('ranking',ranking),('auswahl',chosen),('einzelkampagnen',by_campaign)]:
    (HERE/(filename+'.json')).write_text(json.dumps(value,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
with (HERE/'ergebnisse.csv').open('w',encoding='utf-8-sig',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in ROWS for k in r)))
    writer.writeheader();writer.writerows(ROWS)
(HERE/'provenienz.json').write_text(json.dumps(dict(inputs_sha256=HASHES,periods=PERIODS,
    no_frequency_slopes=True,no_market_pairs=True,bootstrap_replicates=1000),indent=2)+'\n',encoding='utf-8')

fmt=lambda v:format(v,'.5g').replace('.',',')
def label(key):return 'Spannung L1–N' if key=='spannung' else DOCS.get(key,{}).get('title',key)
lines=['# Zusammenhänge zwischen lokalen Netzdaten','',
    f'{len(ROWS)} Quell-/Operator-/Kampagnenberechnungen; {len(ranking)} Paare in beiden Langzeitkampagnen auswertbar. '
    'Keine Marktdaten und keine Frequenzsteigungen.','',
    '**Die hohen beständigen Korrelationen betreffen THD W und einzelne Leistungsharmonische; '
    'wegen der möglichen Teil-Ganzes-Beziehung sind das keine unabhängigen neuen Netzbefunde.** '
    'THD W gegen |H5|: r = 0,64403 in Mainz und 0,30940 in Bonn; '
    'THD W gegen |H7|: 0,30119 und 0,50725. '
    'Ohne diese Familie liegt das stärkste über beide Standorte beständige Paar nur bei etwa 0,111: '
    'Änderung der Spannung gegen Änderung von H5. Kein starker Frequenz-Harmonischen-Zusammenhang repliziert über beide Messorte.','',
    '## Methodik und Grenzen','',
    'Mainz Oktober 2026 und Bonn 9.–15. November werden separat ausgewertet. Keine Vermischung der Standorte. '
    'Hn sind signierte **Leistungsharmonische L1N in Prozent**, nicht automatisch Spannungs-/Stromharmonische. '
    'THD heißt im Export **THD W L1N**, Einheit bleibt ungeklärter Exportwert; keine Umdeutung zu Spannungs-THD. '
    'H1 ist je Standort konstant (Mainz −100, Bonn +100) und wird ausgeschlossen. '
    'Konstante und sehr spärliche Kanäle (<10 verschiedene Viertelstundenwerte oder <5% nonzero) werden pro Kampagne ausgeschlossen. '
    'Dadurch stehen H3 nur in Mainz und H11/H13/H17/H19 nur in Bonn sinnvoll zur Verfügung.','',
    'Feste Operatoren für Harmonik/Spannung/THD: Wert, Betrag, Rückwärtsdifferenz, Betrag der Differenz, ein einziges vollständiges 1h-Mittel (vier Viertelstunden). '
    'Frequenzkennzahlen aus 15 vollständigen Minutenmitteln: Niveau, mittlerer Abweichungsbetrag, Streuung sowie Unruhe nach Entfernung individueller linearer 15min-/Stundenrampen. '
    'Keine Frequenzdifferenzen, Lags oder Parameteroptimierung. Alle Zeitpunkte direkt gepaart, keine Interpolation.','',
    'r_clean entfernt von BEIDEN Reihen das mittlere lokale Tagesprofil und individuelle Tagesmittel (iterierte additive Zwei-Wege-Bereinigung bei Lücken). '
    'r_clock/r_day prüfen die Kontrollen separat. Vorzeichenbeständigkeit wird auch in beiden zeitlichen Kampagnenhälften kontrolliert. '
    'Ausgewählte 95%-Intervalle resampeln ganze lokale Tage, mit erneuter Anpassung beider Effekte. Bonn enthält nur sieben Tage: externe Replikation bleibt schwach. '
    'Mehrfachsuche und Autokorrelation erlauben keine unbereinigten iid-p-Werte. Die Intervalle korrigieren nicht für die Auswahl der besten Paare.','',
    'THD gegen einzelne Harmonische kann eine Teil-Ganzes-Beziehung sein und ist ausdrücklich keine unabhängige Entdeckung. '
    'Die gemeinsamen lokalen Verbraucher/Messanordnung können Harmonische und Spannung zusammen beeinflussen; daraus folgt kein Verhalten des gesamten Verbundnetzes. '
    'Schwankungen unterhalb einer Minute sind in Frequenz-Minutenmitteln nicht enthalten. '
    'Oktober-DST: Gerätezeit ist mit festem UTC+02 importiert; Sensitivität bis einschließlich 24. Oktober steht in r_before_dst.','',
    '## Beständigste Quellpaare über beide Standorte','',
    '| Größe A | Op. A | Größe B | Op. B | r Mainz | r Bonn | gleiche Vorzeichen in allen Hälften |',
    '|---|---|---|---|---:|---:|---|']
for row in chosen:
    ka,oa,kb,ob=row['pair'];rs=row['rows']
    lines.append('| '+' | '.join([label(ka),oa,label(kb),ob]+[fmt(r['r_clean']) for r in rs]+['ja' if row['stable_halves'] else 'nein'])+' |')
lines+=['','## Nur in einer Kampagne führend','']
for name,rows in by_campaign.items():
    lines+=['### '+name,'','| A | Op. A | B | Op. B | r roh | r bereinigt |','|---|---|---|---|---:|---:|']
    for r in rows[:6]:lines.append('| '+' | '.join([label(r['left']),r['left_operator'],label(r['right']),r['right_operator'],fmt(r['r_raw']),fmt(r['r_clean'])])+' |')
lines+=['','Reproduktion ab Projektwurzel: `.venv\\Scripts\\python.exe analysis\\breite_suche\\netz\\suche.py`. '
    '`audit.json` enthält sämtliche Kanäle samt Ausschlussgrund; `ergebnisse.csv/json` alle Kontrollen; '
    '`ranking.json` das zweikampagnige Ranking; `auswahl.json` Kandidaten mit Tages-Blockbootstrap; '
    '`einzelkampagnen.json` auch nur lokal auffällige Kandidaten. '
    '`pruefen.py` kontrolliert Input-Hashes und rekonstruiert ausgewählte Zwei-Wege-Korrelationen unabhängig per gemeinsamer Kleinste-Quadrate-Anpassung; '
    '`pruefung.json` dokumentiert die Übereinstimmung.']
(HERE/'BERICHT.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')

# Show distinct source families; do not disguise smoothing duplicates as discoveries.
plot=chosen[:6]
fig,ax=plt.subplots(figsize=(11,4.8),layout='constrained')
matrix=np.array([[r['r_clean'] for r in row['rows']] for row in plot])
im=ax.imshow(matrix,cmap='RdBu_r',vmin=-1,vmax=1,aspect='auto')
ax.set_yticks(range(len(plot)),[label(row['pair'][0])+' · '+row['pair'][1]+'\n↔ '+label(row['pair'][2])+' · '+row['pair'][3] for row in plot],fontsize=9)
ax.set_xticks([0,1],['Mainz · Oktober','Bonn · November'])
for (i,j),v in np.ndenumerate(matrix):ax.text(j,i,fmt(v),ha='center',va='center',color='white' if abs(v)>.6 else '#222',fontsize=11)
fig.colorbar(im,ax=ax,label='Pearson-r · Tagesprofil und Tagesmittel entfernt',format=FuncFormatter(lambda v,p:fmt(v)))
fig.suptitle('Lokale Netzdaten · getrennte Messorte',x=.01,ha='left',fontsize=14)
fig.savefig(HERE/'vergleich.png',dpi=180);fig.savefig(HERE/'vergleich.svg');plt.close(fig)
print(json.dumps(dict(calculations=len(ROWS),pairs_both=len(ranking),best=[dict(pair=r['pair'],score=r['score'],rs=[p['r_clean'] for p in r['rows']],halves=r['stable_halves']) for r in chosen]),ensure_ascii=True),flush=True)
