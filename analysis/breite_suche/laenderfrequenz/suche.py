"""Supplement: individual CE reporting areas vs frequency, offline only."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from collections import defaultdict
import json,gzip,hashlib,csv
import numpy as np

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
CACHE=ROOT/'.comparison-cache/continental'
LOCAL=ROOT/'editor/web/public/lokal'
TZ=ZoneInfo('Europe/Berlin')
AREAS='AL AT BA BE BG CH CZ DE_LU DK_1 EE ES FR GR HR HU IT_CALA IT_CNOR IT_CSUD IT_NORD IT_SICI IT_SUD LT LV MD ME MK NL PL PT RO RS SI SK XK'.split()
PERIODS=[('Juli 2025',2025,7,'2025-06-30T22:00Z','2025-07-31T22:00Z'),
    ('Oktober 2025',2025,10,'2025-09-30T22:00Z','2025-10-31T23:00Z'),
    ('Juli 2026',2026,7,'2026-06-30T22:00Z','2026-07-31T22:00Z'),
    ('Oktober 2026',2026,10,'2026-09-30T22:00Z','2026-10-30T22:00Z'),
    ('Bonn November 2026',2026,11,'2026-11-08T23:00Z','2026-11-15T23:00Z')]
HASHES={};META={};ROWS=[];DATASETS={}
def load(area,y,m,kind):
    path=CACHE/f'{area}-{y}-{m:02}-{kind}.json.gz'
    if not path.exists():return dict(data={},nativeResolutionSeconds=[],currencies=[])
    content=path.read_bytes();HASHES[path.name]=hashlib.sha256(content).hexdigest()
    return json.loads(gzip.decompress(content))
def balance(d):
    d=d['data'];pos=d.get('imbalance_A01',{});neg=d.get('imbalance_A02',{})
    out={t:-v for t,v in d.get('imbalance_None',{}).items()}
    out.update({t:-v for t,v in d.get('imbalance_A03',{}).items()})
    out.update({t:-v for t,v in pos.items()});out.update(neg)
    for t in pos.keys()&neg.keys():out[t]=neg[t]-pos[t]
    return out
def res(a,g):return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
def corr(a,b):
    a=a-a.mean();b=b-b.mean();den=np.linalg.norm(a)*np.linalg.norm(b)
    return float(a@b/den) if den>1e-10 else None
def variants(a):
    prev=np.r_[np.nan,a[:-1]]
    w=np.stack([np.r_[np.full(i,np.nan),a[:len(a)-i]] if i else a for i in range(4)])
    return {'Wert':a,'Differenz':a-prev,'Betrag Differenz':abs(a-prev),
        'Mittel 1 h':np.mean(w,axis=0)}
freqdoc=json.loads((LOCAL/'freq.json').read_text(encoding='utf-8'))
freq={int(datetime.fromisoformat(t).timestamp()):v for t,v in freqdoc['data'].items()}
for period,y,m,start,end in PERIODS:
    lo,hi=[int(datetime.fromisoformat(t).timestamp()) for t in [start,end]]
    times=np.arange(lo,hi,900)
    labels=[datetime.fromtimestamp(int(t),TZ) for t in times]
    slots=np.array([t.hour*4+t.minute//15 for t in labels])
    daytime=(slots>=24)&(slots<80)
    minutes=np.array([[freq.get(int(t+j*60),np.nan) for j in range(15)] for t in times])
    centered=minutes-minutes.mean(axis=1,keepdims=True)
    x=np.arange(15)-7; e15=centered-(centered@x/(x@x))[:,None]*x
    nohour=np.full_like(minutes,np.nan)
    for h in np.unique(times//3600):
        ix=np.where(times//3600==h)[0]
        if len(ix)!=4 or not np.isfinite(minutes[ix]).all():continue
        v=minutes[ix].ravel(); xx=np.arange(60)-29.5
        nohour[ix]=(v-v.mean()-xx*(xx@(v-v.mean()))/(xx@xx)).reshape(4,15)
    fs={'Frequenzniveau':(minutes.mean(axis=1)-50)*1000,
        'Mittlerer Abweichungsbetrag':abs(minutes-50).mean(axis=1)*1000,
        'Niveau ohne Stundenrampe':nohour.mean(axis=1)*1000,
        'Unruhe ohne Viertelstundenrampe':np.sqrt((e15**2).mean(axis=1))*1000}
    def aligned(raw):
        # ISO canonical keys in source; never interpolate missing intervals.
        mapped={int(datetime.fromisoformat(t).timestamp()):v for t,v in raw.items()}
        return np.array([mapped.get(int(t),np.nan) for t in times],float)
    for area in AREAS:
        gen=load(area,y,m,'generation');ld=load(area,y,m,'load')
        price=load(area,y,m,'price');imb=load(area,y,m,'imbalance')
        sources={code:aligned(v) for code,v in gen['data'].items()}
        if 'load' in ld['data']:sources['Last']=aligned(ld['data']['load'])
        if price.get('currencies')==['EUR'] and 'price' in price['data']:sources['Day-Ahead EUR']=aligned(price['data']['price'])
        bal=balance(imb)
        if area=='DE_LU':
            parts=[balance(load(z,y,m,'imbalance')) for z in ['DE_50HZ','DE_AMPRION','DE_TENNET','DE_TRANSNET']]
            common=set(parts[0]).intersection(*(set(p) for p in parts[1:]))
            bal={t:sum(p[t] for p in parts) for t in common}
        if bal:sources['Bilanzsaldo']=aligned(bal)
        for name,codes in [('Wind',['B18','B19']),('Wind und PV',['B16','B18','B19']),('Kohle',['B02','B05']),('Gas Kohle Biomasse',['B01','B02','B04','B05'])]:
            # Only explicitly reported components, fixed availability over months below.
            available=[code for code in codes if code in sources]
            if available:sources[name]=sum(sources[c] for c in available)
        if 'Last' in sources and 'Wind und PV' in sources:
            sources['Residuallast']=sources['Last']-sources['Wind und PV']
            sources['Wind und PV / Last']=np.divide(100*sources['Wind und PV'],sources['Last'],
                out=np.full_like(sources['Last'],np.nan),where=sources['Last']>0)
        for name,a in sources.items():
            pv=name in ['B16','Wind und PV','Wind und PV / Last','Residuallast']
            META[(area,name,period)]={'generation_codes':sorted(gen['data']),
                'native_resolution_seconds':gen.get('nativeResolutionSeconds',[]) if name.startswith('B') or name in ['Wind','Wind und PV','Kohle','Gas Kohle Biomasse','Residuallast','Wind und PV / Last'] else ld.get('nativeResolutionSeconds',[]) if name=='Last' else imb.get('nativeResolutionSeconds',[]) if name=='Bilanzsaldo' else price.get('nativeResolutionSeconds',[])}
            DATASETS[(period,area,name)]=(times,a,slots,fs,daytime)
            for op,av in variants(a).items():
                for fn,b in fs.items():
                    ok=np.isfinite(av)&np.isfinite(b)&(daytime if pv else True)
                    if ok.sum()<200:continue
                    ar,br=av[ok],b[ok];raw=corr(ar,br)
                    if raw is None:continue
                    clean=corr(res(ar,slots[ok]),res(br,slots[ok]))
                    if clean is None:continue
                    ROWS.append(dict(period=period,area=area,market=name,operator=op,frequency=fn,n=int(ok.sum()),pv_06_20=pv,r_raw=raw,r_clean=clean))
    print(period,len(ROWS),flush=True)
groups=defaultdict(list)
for r in ROWS:groups[(r['area'],r['market'],r['operator'],r['frequency'])].append(r)
ranking=[]
for pair,rs in groups.items():
    months=[r for r in rs if not r['period'].startswith('Bonn')]
    if len(months)!=4:continue
    # Derived fuel sums must have exactly the same declared reporting components.
    if pair[1] in ['Wind','Wind und PV','Kohle','Gas Kohle Biomasse','Residuallast','Wind und PV / Last']:
        used={'Wind':['B18','B19'],'Wind und PV':['B16','B18','B19'],'Residuallast':['B16','B18','B19'],
            'Wind und PV / Last':['B16','B18','B19'],'Kohle':['B02','B05'],'Gas Kohle Biomasse':['B01','B02','B04','B05']}[pair[1]]
        sets=[tuple(c for c in used if c in META[(pair[0],pair[1],r['period'])]['generation_codes']) for r in months]
        if len(set(sets))!=1:continue
    vals=np.array([r['r_clean'] for r in months]);same=np.all(vals>0) or np.all(vals<0)
    ranking.append(dict(pair=list(pair),score=float(min(abs(vals))) if same else 0,periods=rs))
ranking.sort(key=lambda r:r['score'],reverse=True)
selected=[];seen=set()
for r in ranking:
    area,key,op,fn=r['pair']
    if (area,key) in seen:continue
    selected.append(r);seen.add((area,key))
    if len(selected)==20:break
# Publish normalized inputs of displayed candidates; full screening uses local cache.
inputs={}
for row in selected:
    area,key,op,fn=row['pair'];data={}
    for p,_,_,_,_ in PERIODS:
        if (p,area,key) not in DATASETS:continue
        ts,a,*_=DATASETS[(p,area,key)]
        data.update({datetime.fromtimestamp(int(t),ZoneInfo('UTC')).isoformat().replace('+00:00','Z'):float(v) for t,v in zip(ts,a) if np.isfinite(v)})
    inputs[area+' | '+key]=data
with gzip.open(HERE/'auswahl_eingangsdaten.json.gz','wt',encoding='utf-8') as file:json.dump(inputs,file,ensure_ascii=False,separators=(',',':'),allow_nan=False)
with gzip.open(HERE/'alle_ergebnisse.csv.gz','wt',encoding='utf-8',newline='') as file:
    writer=csv.DictWriter(file,fieldnames=ROWS[0].keys());writer.writeheader();writer.writerows(ROWS)
(HERE/'auswahl.json').write_text(json.dumps(selected,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(HERE/'ranking.json').write_text(json.dumps(ranking,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
(HERE/'provenienz.json').write_text(json.dumps(dict(cache_sha256=HASHES,
    frequency_sha256=hashlib.sha256((LOCAL/'freq.json').read_bytes()).hexdigest(),
    areas=AREAS,periods=PERIODS,metadata=[dict(area=a,market=k,period=p,**v) for (a,k,p),v in META.items()],
    calculations=len(ROWS),four_month_pairs=len(ranking),strong_all_four=sum(r['score']>=.3 for r in ranking)),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
fmt=lambda v:format(v,'.5g').replace('.',',')
lines=['# Einzelne europäische Meldegebiete gegen Frequenz','',
    f'{len(ROWS)} Berechnungen, {len(ranking)} über vier Monate vergleichbare Paare; '+str(sum(r['score']>=.3 for r in ranking))+' Paare mit gleichem Vorzeichen und |r| ≥ 0,3 in jedem Monat.','',
    'Vier Monate: Juli/Oktober 2025 und Juli/Oktober 2026; Bonn November als Zusatzkontrolle. '
    'Nur Markt-Netz-Paare. Frequenz aus 15 vollständigen Minutenmitteln je Viertelstunde; keine Frequenzsteigungen. '
    'Zwei zusätzliche Frequenzgrößen entfernen die individuelle lineare Stunden- bzw. Viertelstundenrampe. '
    'Feste Marktoperatoren: Wert, Differenz, Betrag der Differenz, Mittel einer vollständigen Stunde. '
    'Beide Seiten bei PV-haltigen Größen 06–20 Uhr Europe/Berlin. Mittleres Tagesprofil wird separat je Monat von beiden Reihen entfernt. '
    'Keine Lag-, Fenster- oder Schwellenoptimierung. Keine Interpolation. Grobe native Intervalle bleiben konstante Intervalle und liefern keine zusätzlichen unabhängigen Messungen.','',
    'Erzeugungssummen enthalten ausschließlich explizit gemeldete Typen und sind Teilsummen. Das Ranking verwendet für eine Summe in allen vier Monaten dieselben gemeldeten Komponenten. '
    'Fremdwährungspreise sind ausgeschlossen; Bilanzsaldo hat positives Vorzeichen bei Defizit und ist nicht identisch mit betrieblichen NRV-Definitionen. '
    'Gebiete sind Meldegebiete, keine vollständigen physischen Netze; nationale italienische Zonen werden separat betrachtet. Türkei, Ukraine, Nordafrika ausgeschlossen.','',
    '| Gebiet | Marktgröße | Operator | Frequenzgröße | Jul 25 | Okt 25 | Jul 26 | Okt 26 | Bonn Nov |',
    '|---|---|---|---|---:|---:|---:|---:|---:|']
for r in selected:
    vals={p['period']:p['r_clean'] for p in r['periods']}
    display=r['pair'].copy()
    display[0]='DE' if display[0]=='DE_LU' else display[0]
    display[1]={'B01':'Biomasse','B02':'Braunkohle','B04':'Gas','B05':'Steinkohle','B10':'Pumpspeicher','B11':'Laufwasser','B12':'Speicherwasser','B14':'Kernenergie','B16':'PV','B18':'Offshore-Wind','B19':'Onshore-Wind'}.get(display[1],display[1])
    lines.append('| '+' | '.join(display+[fmt(vals[p]) if p in vals else '–' for p,_,_,_,_ in PERIODS])+' |')
lines+=['','Die Rangfolge ist explorativ und über viele verwandte Varianten ausgewählt; sie ist keine unabhängige Bestätigung oder Kausalitätsprüfung. '
    'Hohes r einer einzelnen Zone muss mit anderen Monaten und ggf. ausgeschlossenem deutschem Anteil kontrolliert werden. '
    'Vollständige Reproduktion benötigt den vorhandenen lokalen ENTSO-E-Cache, keinen API-Key; die normierten Eingänge der 20 angezeigten Kandidaten werden komprimiert mitgeliefert. '
    'Oktober-2026-Zeitbezug nach der Zeitumstellung ist in den Fluke-Daten ungeklärt; der Befund muss zusätzlich vor dem 25. Oktober kontrolliert werden.']
(HERE/'BERICHT.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
print(json.dumps(dict(calculations=len(ROWS),pairs=len(ranking),strong=sum(r['score']>=.3 for r in ranking),top=[dict(pair=r['pair'],score=r['score'],rs=[p['r_clean'] for p in r['periods']]) for r in selected[:8]])),flush=True)
