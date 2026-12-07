"""Offline screening: local signed power harmonics vs DE/NL/BE/FR markets.

No market-market pairs, interpolation, lag optimization, frequency slopes or
window tuning. Complete-case correlations are campaign-specific.
"""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from collections import defaultdict
import json,gzip,hashlib,csv,os,sys
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
LOCAL=ROOT/'editor/web/public/lokal'
CACHE=ROOT/'.comparison-cache/continental'
TZ=ZoneInfo('Europe/Berlin')
HERE.mkdir(parents=True,exist_ok=True)
PERIODS=[('Mainz','2026-09-30T22:00Z','2026-10-30T22:00Z'),
         ('Bonn','2026-11-08T23:00Z','2026-11-15T23:00Z')]
LABELS={};UNITS={};RAW={};META={};HASHES={}
NORMALIZED_INPUT=HERE/'marktdaten.json.gz'
USE_SNAPSHOT='--normalized-input' in sys.argv or not CACHE.exists()
epoch=lambda s:int(datetime.fromisoformat(s).timestamp())
def add(key,title,unit,data,meta=None):
    LABELS[key]=title;UNITS[key]=unit
    RAW[key]={epoch(t):float(v) for t,v in data.items() if isinstance(v,(int,float)) and np.isfinite(v)}
    META[key]=meta or {}
def combine(parts):
    if not parts:return {}
    common=set(parts[0]).intersection(*(set(p) for p in parts[1:]))
    return {t:sum(p[t] for p in parts) for t in common}
def balance(d):
    d=d['data'];pos=d.get('imbalance_A01',{});neg=d.get('imbalance_A02',{})
    result={t:-v for t,v in d.get('imbalance_None',{}).items()}
    result.update({t:-v for t,v in d.get('imbalance_A03',{}).items()})
    result.update({t:-v for t,v in pos.items()});result.update(neg)
    for t in pos.keys()&neg.keys():result[t]=neg[t]-pos[t]
    return result
codes={'B01':'Biomasse','B02':'Braunkohle','B03':'Kohlegas','B04':'Gas','B05':'Steinkohle',
    'B06':'Öl','B07':'Ölschiefer','B08':'Torf','B09':'Geothermie','B10':'Pumpspeicher',
    'B11':'Laufwasser','B12':'Speicherwasser','B14':'Kernenergie','B15':'sonstige EE',
    'B16':'PV','B17':'Abfall','B18':'Offshore-Wind','B19':'Onshore-Wind','B20':'Sonstige','B25':'Speicher B25'}
for zone in ([] if USE_SNAPSHOT else ['DE_LU','NL','BE','FR']):
    docs={};audit={}
    for kind in ['generation','load','price','imbalance','balancing_price']:
        parts=[]
        for month in [10,11]:
            path=CACHE/f'{zone}-2026-{month:02}-{kind}.json.gz'
            body=path.read_bytes();HASHES[path.name]=hashlib.sha256(body).hexdigest()
            d=json.loads(gzip.decompress(body));parts.append(d)
        merged={}
        for d in parts:
            for key,values in d['data'].items():merged.setdefault(key,{}).update(values)
        docs[kind]=dict(data=merged)
        audit[kind]=dict(nativeResolutionSeconds=sorted(set(s for d in parts for s in d.get('nativeResolutionSeconds',[]))),
            currencies=sorted(set(s for d in parts for s in d.get('currencies',[]))))
    # Full normalized inputs (without cache query metadata/tokens) remain reproducible.
    for code,values in docs['generation']['data'].items():
        add(f'{zone}:gen:{code}',f'{zone} · {codes.get(code,code)}','MW',values,audit['generation'])
    add(zone+':load',zone+' · Last','MW',docs['load']['data'].get('load',{}),audit['load'])
    assert audit['price']['currencies'] in [[],['EUR']]
    add(zone+':price',zone+' · Day-Ahead-Preis','EUR/MWh',docs['price']['data'].get('price',{}),audit['price'])
    for field,label in [('balancing_price_A04','Ausgleichsenergie Überschuss'),('balancing_price_A05','Ausgleichsenergie Defizit')]:
        assert audit['balancing_price']['currencies'] in [[],['EUR']]
        add(zone+':'+field,zone+' · '+label,'EUR/MWh',docs['balancing_price']['data'].get(field,{}),audit['balancing_price'])
    b=balance(docs['imbalance'])
    if b:add(zone+':balance',zone+' · Bilanzsaldo (Defizit positiv)','MW',b,audit['imbalance'])
    # Derived national quantities use the same national area and strict complete sums.
    gen=docs['generation']['data'];load=docs['load']['data'].get('load',{})
    def derived(name,parts,share=False,residual=False):
        available=[gen[c] for c in parts if c in gen]
        if not available:return
        v=combine(available)
        if residual:v={t:load[t]-v[t] for t in v.keys()&load.keys()}
        elif share:v={t:100*v[t]/load[t] for t in v.keys()&load.keys() if load[t]>0}
        add(zone+':'+name,zone+' · '+name,'%' if share else 'MW',v,dict(components=[c for c in parts if c in gen]))
    derived('Wind',['B18','B19']);derived('Wind+PV',['B16','B18','B19'])
    derived('Residuallast',['B16','B18','B19'],residual=True)
    derived('Wind+PV/Last',['B16','B18','B19'],share=True)
    derived('PV/Last',['B16'],share=True)
    derived('Gas+Kohle+Biomasse',['B01','B02','B04','B05'])
    derived('Gas+Kohle+Biomasse/Last',['B01','B02','B04','B05'],share=True)
    derived('Synchron-Näherung/Last',['B01','B02','B03','B04','B05','B06','B07','B08','B09','B10','B11','B12','B14','B17'],share=True)
if USE_SNAPSHOT:
    body=NORMALIZED_INPUT.read_bytes();saved=json.loads(gzip.decompress(body))
    HASHES['normalized/marktdaten.json.gz']=hashlib.sha256(body).hexdigest()
    LABELS.update(saved['labels']);UNITS.update(saved['units']);META.update(saved['metadata'])
    RAW.update({key:{int(t):float(v) for t,v in values.items()} for key,values in saved['data'].items()})
MARKETS=list(RAW)
# German operational/quality assured balance available only as separate definition.
for key in ['nrv-op','nrv-qs']:
    path=LOCAL/(key+'.json');body=path.read_bytes();HASHES['local/'+key]=hashlib.sha256(body).hexdigest()
    d=json.loads(body);add('DE_LU:'+key,'DE · '+d['title'],d['unit'],d['data'])
MARKETS=list(RAW)
for key in [f'h{n}' for n in range(51)]+['thd','spannung']:
    path=LOCAL/(key+'.json');body=path.read_bytes();HASHES['local/'+key]=hashlib.sha256(body).hexdigest()
    d=json.loads(body);add(key,d['title'],d['unit'],d['data'])
NET=[key for key in [f'h{n}' for n in range(51)]+['thd','spannung']
     if key!='h1' and len(set(RAW[key].values()))>=10]
# Signed aggregate and amplitude norm are not THD; explicitly power-harmonic proxies.
for name,title,fn in [('harmonic_l2','L2-Norm signierter Leistungsharmonischer H3–H19',lambda v:np.sqrt(sum(x*x for x in v))),
        ('harmonic_sum','Summe signierter Leistungsharmonischer H3–H19',sum)]:
    keys=['h3','h5','h7','h11','h13','h17','h19'];common=set.intersection(*(set(RAW[k]) for k in keys))
    RAW[name]={t:float(fn([RAW[k][t] for k in keys])) for t in common};LABELS[name]=title;UNITS[name]='%';META[name]=dict(components=keys);NET.append(name)
snapshot=dict(labels=LABELS,units=UNITS,metadata=META,
    data={k:{str(t):v for t,v in sorted(RAW[k].items())} for k in MARKETS})
LABELS={k:('Spannung L1–N' if k=='spannung' else v.replace('DE_LU','DE')) for k,v in LABELS.items()}
snapshot['labels']=LABELS
(HERE/'marktdaten.json.gz').write_bytes(gzip.compress(json.dumps(snapshot,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))

def variants(a,market=False):
    prev=np.r_[np.nan,a[:-1]]
    w=np.stack([a]+[np.r_[np.full(i,np.nan),a[:-i]] for i in [1,2,3]])
    full=np.isfinite(w).all(axis=0)
    result={'Wert':a,'Betrag':np.abs(a),'Differenz':a-prev,'Betrag Differenz':np.abs(a-prev),
        'Mittel 1h':np.where(full,w.mean(axis=0),np.nan)}
    if market:result.update({'Minimum 1h':np.where(full,w.min(axis=0),np.nan),'Maximum 1h':np.where(full,w.max(axis=0),np.nan)})
    return result
def res(a,g):
    return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
def two(a,s,d):
    x=a.copy()
    for _ in range(30):
        old=x;x=res(res(x,s),d)
        if np.max(np.abs(x-old))<1e-10:break
    return x
def corr(a,b):
    if len(a)<60:return None
    a=a-a.mean();b=b-b.mean();den=np.sqrt((a*a).sum()*(b*b).sum())
    return float((a*b).sum()/den) if den>1e-16 else None
def pv_key(k):return any(w in k for w in ['B16','PV','Residuallast'])
ROWS=[];DATASETS={};ELIGIBILITY=[]
for period,start,end in PERIODS:
    idx=np.arange(epoch(start),epoch(end),900)
    dates=[datetime.fromtimestamp(int(t),TZ) for t in idx]
    slots=np.array([t.hour*4+t.minute//15 for t in dates]);days=np.array([t.date().toordinal() for t in dates]);days-=days.min()
    daytime=(slots>=24)&(slots<80);half=idx<(epoch(start)+epoch(end))/2
    ms={(k,op):v for k in MARKETS for op,v in variants(np.array([RAW[k].get(int(t),np.nan) for t in idx]),True).items()}
    ns={}
    for k in NET:
        a=np.array([RAW[k].get(int(t),np.nan) for t in idx]);v=a[np.isfinite(a)]
        eligibility=dict(period=period,key=k,n=len(v),distinct=len(np.unique(v)),nonzero_fraction=float(np.mean(v!=0)),std=float(np.std(v)))
        eligibility['fragile']=eligibility['distinct']<10 or eligibility['nonzero_fraction']<.05
        ELIGIBILITY.append(eligibility)
        if eligibility['distinct']<10 or np.std(v)<1e-10:continue
        for op,b in variants(a).items():ns[(k,op)]=b
    DATASETS[period]=(idx,slots,days,daytime,ms,ns)
    cache={}
    def prepared(a,mask,token):
        ck=(token,mask.tobytes())
        if ck not in cache:
            v=a[mask];s=slots[mask];d=days[mask]
            cache[ck]=(v,res(v,s),two(v,s,d))
        return cache[ck]
    for (mk,mo),a in ms.items():
        pv=pv_key(mk)
        for (nk,no),b in ns.items():
            valid=np.isfinite(a)&np.isfinite(b)&(daytime if pv else True)
            if valid.sum()<200:continue
            av,ac,ad=prepared(a,valid,('m',mk,mo));bv,bc,bd=prepared(b,valid,('n',nk,no))
            raw=corr(av,bv);clean=corr(ac,bc);within=corr(ad,bd)
            if raw is None or clean is None or within is None:continue
            vals=[]
            for halfmask in [half,~half]:
                m=valid&halfmask
                vals.append(corr(two(a[m],slots[m],days[m]),two(b[m],slots[m],days[m])) if m.sum()>=60 else None)
            before=valid&(idx<epoch('2026-10-24T22:00Z'))
            dst=corr(two(a[before],slots[before],days[before]),two(b[before],slots[before],days[before])) if period=='Mainz' and before.sum()>=200 else None
            ROWS.append(dict(period=period,country=mk.split(':')[0],market=mk,market_op=mo,network=nk,network_op=no,
                pv_06_20=pv,n=int(valid.sum()),r_raw=raw,r_clock_clean=clean,r_within_day=within,
                r_first_half=vals[0],r_second_half=vals[1],r_before_dst=dst))
    print(period,'finished',len(ROWS),'rows; cache',len(cache),flush=True)
groups=defaultdict(list)
for row in ROWS:groups[(row['market'],row['market_op'],row['network'],row['network_op'])].append(row)
rank=[]
for pair,rs in groups.items():
    if len(rs)!=2:continue
    vals=[r['r_within_day'] for r in rs]
    same=vals[0]*vals[1]>0
    halves=[v for r in rs for v in [r['r_first_half'],r['r_second_half']]]
    halfsame=all(v is not None and v*vals[0]>0 for v in halves)
    e=[r for r in ELIGIBILITY if r['key']==pair[2]]
    fragile=any(r['fragile'] for r in e)
    score=min(map(abs,vals)) if same and not fragile else 0
    rank.append(dict(pair=list(pair),score=score,same_sign=same,halves_same_sign=halfsame,fragile=fragile,periods=rs))
rank.sort(key=lambda r:r['score'],reverse=True)
selected=[];seen=set()
for r in rank:
    mk,mo,nk,no=r['pair']
    # Diverse physical pairs; don't fill the report with related windows.
    if (mk,nk) in seen or not r['halves_same_sign']:continue
    selected.append(r);seen.add((mk,nk))
    if len(selected)==16:break
fmt=lambda x:'–' if x is None else format(x,'.5g').replace('.',',')
for name,v in [('ranking',rank),('auswahl',selected),('kanalqualitaet',ELIGIBILITY)]:
    (HERE/(name+'.json')).write_text(json.dumps(v,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
with gzip.open(HERE/'alle_ergebnisse.csv.gz','wt',encoding='utf-8-sig',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(ROWS[0]));w.writeheader();w.writerows(ROWS)
(HERE/'provenienz.json').write_text(json.dumps(dict(input_hashes_sha256=HASHES,labels=LABELS,units=UNITS,source_metadata=META,
    market_sources=len(MARKETS),network_sources=NET,periods=PERIODS,calculations=len(ROWS),pairs_both_campaigns=len(rank),
    excluded_constant=[k for k in [f'h{n}' for n in range(51)] if k not in NET],
    excluded_h1='Only ±100; fundamental normalization/sign, not harmonic distortion',
    original_resolution_note='BE generation is native 60 minutes; repeated quarter-hour means are not independent observations.'),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
lines=['# Harmonische und Marktdaten: DE, NL, BE, FR','',
    f'{len(MARKETS)} Marktquellen × feste Operatoren gegen {len(NET)} vorselektierte Netzgrößen. '
    f'{len(ROWS):,} Kampagnenberechnungen und {len(rank):,} in Mainz und Bonn auswertbare Paare.'.replace(',','.'),'',
    '## Methode und Bedeutung','',
    'Die Hn-Reihen sind signierte **Leistungsharmonische in Prozent**, keine Spannungsharmonischen. '
    'H1 besteht nur aus ±100 und wird ausgeschlossen. Konstante bzw. weniger als zehn unterschiedliche Werte werden ausgeschlossen. '
    'Kanäle mit weniger als 5 % nichtnull Werten in einer Kampagne werden als fragil markiert und nicht als robuste Kandidaten gerankt. '
    'THD heißt im Export „THD W L1N“; die Einheit „Exportwert“ wird nicht eigenmächtig in einen standardisierten Spannungs-THD-Prozentwert umgedeutet. '
    'L2-Norm und signierte Summe H3/H5/H7/H11/H13/H17/H19 sind ausdrücklich eigene Proxys, keine rekonstruierte normgerechte THD.','',
    'Marktquellen: nationale ENTSO-E Last, gemeldete Erzeugungsarten, Day-Ahead- und Ausgleichsenergiepreise, Bilanzsalden sowie feste Summen/Anteile. '
    'Nur DE/NL/BE/FR; keine CE-Summe. Deutschland zusätzlich betrieblicher/qualitätsgesicherter NRV. '
    'Alle Fremdwährungen geprüft: verwendete Preisreihen sind EUR. Fehlende Meldungen sind keine Nullen. '
    'Abgeleitete Größen summieren ausschließlich im Land gemeldete Erzeugungsarten; der Synchronanteil ist eine Näherung.','',
    'Operatoren: Wert, Betrag, Rückwärtsdifferenz, Betrag der Differenz, ein einziges fixes gleitendes Stundenmittel (vier vollständige Viertelstunden); '
    'bei Marktdaten zusätzlich Minimum und Maximum desselben festen Stundenfensters. Keine Steigungsoperatoren, keine Lag-, Fenster- oder Schwellenoptimierung. '
    'Jedes PV-haltige Paar inklusive Residuallast wird beidseitig auf 06:00 ≤ Ortszeit < 20:00 begrenzt. '
    'Minimale Hauptstichprobe 200, Halbkampagnenkontrollen mindestens 60 Werte.','',
    'Mainz Oktober und Bonn November bleiben getrennt. Roh-r, r nach Abzug mittlerer Tagesprofile und r nach zusätzlichem Abzug individueller Tagesmittel werden ausgewiesen. '
    'Die Zwei-Wege-Bereinigung berücksichtigt Lücken durch alternierende Projektion. Ranking: kleinstes |r| beider Kampagnen nach dieser strengsten Kontrolle bei gleichem Vorzeichen. '
    'Die Auswahl verlangt außerdem dasselbe Vorzeichen in beiden Hälften BEIDER Kampagnen. '
    'Das ist eine explorative Replikationskontrolle, keine unabhängige Bestätigung der nachträglich ausgewählten Paare.','',
    '## Führende vielfältige Kandidaten','',
    '| Markt | Operator | Netzgröße | Operator | Mainz roh | Mainz bereinigt | Bonn roh | Bonn bereinigt | schwächste Hälfte |',
    '|---|---|---|---|---:|---:|---:|---:|---:|']
for r in selected:
    mk,mo,nk,no=r['pair'];a,b=r['periods'];halves=[p[k] for p in r['periods'] for k in ['r_first_half','r_second_half']]
    lines.append('| '+' | '.join([LABELS[mk],mo,LABELS[nk],no,fmt(a['r_raw']),fmt(a['r_within_day']),fmt(b['r_raw']),fmt(b['r_within_day']),fmt(min(map(abs,halves)))])+' |')
lines+=['','## Grenzen','',
    'Viele Operator-/Quellpaare sind fast identisch, und die Zeitreihen sind autokorreliert. Es werden keine iid-p-Werte behauptet. '
    'Nur zwei örtlich und zeitlich unterschiedliche Messkampagnen stehen für Harmonische zur Verfügung. '
    'Lokale Lasten und Geräte, Leistungsflussrichtung, Messbereich/Quantisierung und Spannungsniveau können Harmonische wesentlich prägen. '
    'Signierte Leistungsharmonische bzw. deren Differenzen sind nicht gleichbedeutend mit harmonischer Spannungsamplitude oder Netzdämpfung. '
    'Gleiche Vorzeichen über Länder sind kein Nachweis einer Fernwirkung dieses Marktgebietes; Marktreihen sind grenzüberschreitend gekoppelt.','',
    'Oktober wurde mit festem UTC+02 importiert; der Zeitbezug nach der Umstellung ist ungeklärt. '
    'Deshalb ist in allen Mainzer Ergebniszeilen zusätzlich die Kontrolle bis einschließlich 24. Oktober enthalten. '
    'BE-Erzeugung ist ursprünglich stündlich, auf Viertelstunden konstant wiederholt; diese erzeugen keine zusätzliche Information.','',
    'Reproduktion ab Projektwurzel: `.venv\\Scripts\\python.exe analysis\\breite_suche\\harmonische\\suche.py`. '
    'Die ursprünglichen Offline-Caches liegen lokal unter `.comparison-cache/continental`; '
    '`marktdaten.json.gz` enthält die hier normiert verwendeten Marktwerte ohne API-Abfrageparameter/Schlüssel. '
    'Ohne Cache wird dieser mitgelieferte Snapshot automatisch verwendet; `--normalized-input` erzwingt ihn auch bei vorhandenem Cache. '
    '`alle_ergebnisse.csv.gz` enthält sämtliche Vergleiche, `ranking.json` das vollständige Ranking und `kanalqualitaet.json` die Kanaleignung.']
(HERE/'BERICHT.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
chosen=selected[:8]
fig,ax=plt.subplots(figsize=(11,6),layout='constrained')
matrix=np.array([[r['periods'][0]['r_raw'],r['periods'][0]['r_within_day'],r['periods'][1]['r_raw'],r['periods'][1]['r_within_day']] for r in chosen])
im=ax.imshow(matrix,cmap='RdBu_r',vmin=-.8,vmax=.8,aspect='auto')
ax.set_yticks(range(len(chosen)),[LABELS[r['pair'][0]]+' · '+r['pair'][1]+'\n'+LABELS[r['pair'][2]]+' · '+r['pair'][3] for r in chosen],fontsize=8)
ax.set_xticks(range(4),['Mainz roh','Mainz bereinigt','Bonn roh','Bonn bereinigt'])
for (i,j),v in np.ndenumerate(matrix):ax.text(j,i,fmt(v),ha='center',va='center',fontsize=9,color='white' if abs(v)>.5 else '#222')
fig.colorbar(im,ax=ax,shrink=.8,label='Pearson-r',format=FuncFormatter(lambda v,p:fmt(v)))
fig.suptitle('Leistungsharmonische und nationale Marktdaten',x=.01,ha='left',fontsize=14)
fig.savefig(HERE/'vergleich.png',dpi=180);plt.close(fig)
print(json.dumps(dict(calculations=len(ROWS),pairs_both_campaigns=len(rank),strong_both=sum(r['score']>=.3 and r['halves_same_sign'] for r in rank),
    top=[dict(pair=r['pair'],score=r['score'],r=[p['r_within_day'] for p in r['periods']],halves=[[p['r_first_half'],p['r_second_half']] for p in r['periods']]) for r in selected[:8]]),ensure_ascii=True),flush=True)
