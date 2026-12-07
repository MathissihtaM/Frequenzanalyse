"""Broad network/market screening; no network slopes, fetches or market-market pairs."""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from collections import defaultdict
import json,csv,gzip,hashlib
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
DATA=ROOT/'editor/web/public/lokal'
TZ=ZoneInfo('Europe/Berlin')
PERIODS=[('Juli 2025','2025-06-30T22:00Z','2025-07-31T22:00Z'),
 ('Oktober 2025','2025-09-30T22:00Z','2025-10-31T23:00Z'),
 ('Juli 2026','2026-06-30T22:00Z','2026-07-31T22:00Z'),
 ('Oktober 2026','2026-09-30T22:00Z','2026-10-30T22:00Z'),
 ('Bonn November 2026','2026-11-08T23:00Z','2026-11-15T23:00Z')]
KEYS=['last','solar','onshore','offshore','preis','erdgas','kohle','biomasse','pumpspeicher',
 'synchron-anteil','thermisch-anteil','umrichter-anteil','rebap','rebap-over','nrv-op','nrv-qs']
KEYS+=sorted(p.stem for p in DATA.glob('ce-*.json') if p.stem not in ['ce-last-erzeugungsgebiete','ce-last-meldende-gebiete'])
DOCS={};RAW={};HASHES={}
for key in KEYS+['freq','ce-last-erzeugungsgebiete']:
 content=(DATA/(key+'.json')).read_bytes();HASHES[key]=hashlib.sha256(content).hexdigest()
 DOCS[key]=json.loads(content)
 RAW[key]={int(datetime.fromisoformat(t).timestamp()):float(v) for t,v in DOCS[key]['data'].items() if isinstance(v,(int,float)) and np.isfinite(v)}

def pearson(a,b):
 a=a-a.mean();b=b-b.mean();den=np.sqrt((a@a)*(b@b))
 return float(a@b/den) if den>1e-10 else None
def residual(a,g):
 return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
def twoway(a,g,days):
 _,di=np.unique(days,return_inverse=True);a=a.copy()
 for _ in range(60):
  prev=a.copy();a=residual(residual(a,g),di)
  if np.max(np.abs(a-prev))<1e-9:break
 return a
def rolling(a,method='mean'):
 s=np.stack([a]+[np.r_[np.full(i,np.nan),a[:-i]] for i in range(1,4)])
 return getattr(np,method)(s,axis=0)
def ops(a):
 d=np.r_[np.nan,np.diff(a)]
 return {'Wert':a,'Differenz':d,'Betrag der Differenz':abs(d),'Mittel 1 h':rolling(a),
  'Abweichung vom Stundenmittel':a-rolling(a)}
def shifted(a,lag):
 # Positive lag: market is observed AFTER the network observation.
 steps=lag//15
 if steps==0:return a
 if steps>0:return np.r_[a[steps:],np.full(steps,np.nan)]
 return np.r_[np.full(-steps,np.nan),a[:steps]]
LAGS=[-60,-15,0,15,60]
ROWS=[];DATASETS={};MARKET_DESCRIPTIONS={};FREQ_DESCRIPTIONS={}
for pi,(period,start,end) in enumerate(PERIODS):
 lo,hi=[int(datetime.fromisoformat(t).timestamp()) for t in (start,end)]
 times=np.arange(lo,hi,900);local=[datetime.fromtimestamp(int(t),TZ) for t in times]
 slot=np.array([v.hour*4+v.minute//15 for v in local]);days=np.array([v.date().isoformat() for v in local]);daytime=(slot>=24)&(slot<80)
 def align(k):return np.array([RAW[k].get(int(t),np.nan) for t in times])
 markets={k:align(k) for k in KEYS}
 for key in KEYS:MARKET_DESCRIPTIONS[key]=DOCS[key]['title']
 # Fixed physical combinations, not coefficients fitted to maximize r.
 for pre in ['de','ce']:
  src=lambda k:markets[('' if pre=='de' else 'ce-')+k]
  load=src('last');pv=src('solar');wind=src('onshore')+src('offshore')
  derived={'wind':wind,'wind-pv':wind+pv,'residuallast':load-wind-pv,
   'pv-lastanteil':100*pv/load,'wind-lastanteil':100*wind/load,
   'wind-pv-lastanteil':100*(wind+pv)/load,
   'gas-kohle-biomasse':src('erdgas')+src('kohle')+src('biomasse'),
   'gas-kohle-biomasse-lastanteil':100*(src('erdgas')+src('kohle')+src('biomasse'))/load,
   'pumpspeicher-lastanteil':100*src('pumpspeicher')/load}
  for k,v in derived.items():
   key=pre+'-berechnet-'+k;markets[key]=v;MARKET_DESCRIPTIONS[key]=pre.upper()+' · '+k
 markets['de-rebap-preisspread']=markets['rebap']-markets['preis'];MARKET_DESCRIPTIONS['de-rebap-preisspread']='DE · reBAP minus Day-Ahead'
 markets['de-nrv-lastanteil']=100*markets['nrv-op']/markets['last'];MARKET_DESCRIPTIONS['de-nrv-lastanteil']='DE · NRV / Last'
 markets['ce-bilanz-lastanteil']=100*markets['ce-bilanzsaldo']/markets['ce-last'];MARKET_DESCRIPTIONS['ce-bilanz-lastanteil']='CE · Bilanzsaldo / Last'
 # Core footprint for CE derived mix must match; don't sum differing geography.
 # Existing published CE wind/PV/residual/thermal sources are the authoritative combinations.
 for suffix in ['wind','wind-pv','residuallast','wind-pv-lastanteil','gas-kohle-biomasse','gas-kohle-biomasse-lastanteil']:
  markets.pop('ce-berechnet-'+suffix,None)
 # PV / Last uses published matched-footprint denominator (not all reporting load).
 den=RAW['ce-last-erzeugungsgebiete']
 # Individual PV/wind type footprints may still differ; mark these ratios as approximate.
 markets['ce-berechnet-pv-lastanteil']=100*markets['ce-solar']/np.array([den.get(int(t),np.nan) for t in times])
 minute=np.array([[RAW['freq'].get(int(t+j*60),np.nan) for j in range(15)] for t in times])
 validmin=np.isfinite(minute).all(axis=1);v=(minute-50)*1000
 x=np.arange(15)-7;center=v-v.mean(axis=1,keepdims=True)
 e=center-(center@x/(x@x))[:,None]*x
 hres=np.full_like(v,np.nan)
 for h in np.unique(times//3600):
  ii=np.where(times//3600==h)[0]
  if len(ii)!=4 or not validmin[ii].all():continue
  a=v[ii].ravel();xx=np.arange(60)-29.5
  hres[ii]=(a-a.mean()-xx*(xx@(a-a.mean()))/(xx@xx)).reshape(4,15)
 freqs={'Niveau':v.mean(axis=1),'Median':np.median(v,axis=1),'Betrag Niveau':abs(v.mean(axis=1)),
  'Mittlerer Betrag':abs(v).mean(axis=1),'RMS Abweichung':np.sqrt((v*v).mean(axis=1)),
  '95%-Quantil Betrag':np.quantile(abs(v),.95,axis=1),'Maximaler Betrag':abs(v).max(axis=1),
  'Streuung':v.std(axis=1),'Spannweite':np.ptp(v,axis=1),
  'Anteil über 50 Hz':(v>0).mean(axis=1),'Anteil |Abweichung| > 20 mHz':(abs(v)>20).mean(axis=1),
  'Anteil |Abweichung| > 50 mHz':(abs(v)>50).mean(axis=1),
  'Unruhe ohne Viertelstundenrampe':np.sqrt((e*e).mean(axis=1)),
  'Niveau ohne Stundenrampe':hres.mean(axis=1),
  'Unruhe ohne Stundenrampe':np.sqrt((hres*hres).mean(axis=1))}
 for a in freqs.values():a[~validmin]=np.nan
 # One fixed averaging window, never a sweep of selectable numeric parameters.
 for key in ['Niveau','Mittlerer Betrag','Streuung','Unruhe ohne Viertelstundenrampe']:
  freqs[key+' · Mittel 1 h']=rolling(freqs[key])
 freqs['Max. Betrag · Maximum 1 h']=rolling(freqs['Maximaler Betrag'],'max')
 freqs['Niveau · Minimum 1 h']=rolling(freqs['Niveau'],'min')
 freqs['Niveau · Maximum 1 h']=rolling(freqs['Niveau'],'max')
 transformed={(k,op):a for k,vv in markets.items() for op,a in ops(vv).items()}
 DATASETS[period]=(times,slot,days,daytime,transformed,freqs)
 for (key,op),base in transformed.items():
  pv=any(k in key for k in ['solar','pv','residuallast','umrichter'])
  for lag in LAGS:
   a=shifted(base,lag);maskday=daytime & (shifted(daytime.astype(float),lag)==1) if pv else np.ones(len(times),bool)
   for fn,b in freqs.items():
    good=np.isfinite(a)&np.isfinite(b)&maskday
    n=int(good.sum())
    if n<200:continue
    av,bv=a[good],b[good];r=pearson(av,bv)
    if r is None:continue
    ar,br=residual(av,slot[good]),residual(bv,slot[good]);clean=pearson(ar,br)
    if clean is None:continue
    ROWS.append(dict(period=period,region='CE' if key.startswith('ce-') else 'DE',market=key,operator=op,
     frequency=fn,market_lag_minutes=lag,pv_06_20=pv,n=n,days=int(len(np.unique(days[good]))),r_raw=r,r_clean=clean))
 print(period,len(ROWS),'rows',flush=True)

groups=defaultdict(list)
for r in ROWS:groups[(r['market'],r['operator'],r['frequency'],r['market_lag_minutes'])].append(r)
rank=[]
for pair,rows in groups.items():
 months=[r for r in rows if not r['period'].startswith('Bonn')]
 if len(months)!=4:continue
 vals=np.array([r['r_clean'] for r in months]);same=np.all(vals>0) or np.all(vals<0)
 score=float(min(abs(vals))) if same else 0
 training=vals[:2];train_score=float(min(abs(training))) if training[0]*training[1]>0 else 0
 rank.append(dict(pair=list(pair),region=months[0]['region'],score=score,train2025_score=train_score,periods=rows))
rank.sort(key=lambda r:r['score'],reverse=True)
# Diverse top 15 plus predeclared zero-lag representatives, with stringent controls.
selected=[];seen=set()
for row in rank:
 key,op,fn,lag=row['pair'];family=(key,fn,lag)
 if family in seen:continue
 selected.append(row);seen.add(family)
 if len(selected)==15:break
for region in ['DE','CE']:
 row=next(r for r in rank if r['region']==region and r['pair'][3]==0)
 if row not in selected:selected.append(row)
for row in selected:
 key,op,fn,lag=row['pair']
 for r in row['periods']:
  times,slot,days,daytime,markets,freqs=DATASETS[r['period']]
  a,b=shifted(markets[(key,op)],lag),freqs[fn]
  good=np.isfinite(a)&np.isfinite(b)
  if r['pv_06_20']:good &=daytime & (shifted(daytime.astype(float),lag)==1)
  r['r_within_day']=pearson(twoway(a[good],slot[good],days[good]),twoway(b[good],slot[good],days[good]))
  # Disjoint chronological half-months assess dependence on individual events.
  halves=[]
  for half in [times<(times[0]+times[-1])/2,times>=(times[0]+times[-1])/2]:
   ok=good&half
   halves.append(pearson(residual(a[ok],slot[ok]),residual(b[ok],slot[ok])) if ok.sum()>=100 else None)
  r['r_first_second_half']=halves
  if r['period']=='Oktober 2026':
   ok=good&(times<int(datetime.fromisoformat('2026-10-24T22:00Z').timestamp()))
   r['r_before_dst']=pearson(residual(a[ok],slot[ok]),residual(b[ok],slot[ok]))

with gzip.open(HERE/'alle_ergebnisse.csv.gz','wt',encoding='utf-8',newline='') as file:
 w=csv.DictWriter(file,fieldnames=list(dict.fromkeys(k for r in ROWS for k in r)));w.writeheader();w.writerows(ROWS)
(HERE/'auswahl.json').write_text(json.dumps(selected,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
# Full ranking is compact: period values are kept in the exhaustive gzip CSV.
compact=[{k:v for k,v in row.items() if k!='periods'}|{'r_by_period':{r['period']:r['r_clean'] for r in row['periods']}} for row in rank]
with gzip.open(HERE/'ranking.json.gz','wt',encoding='utf-8') as file:json.dump(compact,file,ensure_ascii=False,separators=(',',':'),allow_nan=False)
summary=dict(calculations=len(ROWS),four_month_pairs=len(rank),market_sources=len(markets)//5,
 frequency_features=len(freqs),lags_minutes=LAGS,strong_all4=sum(r['score']>=.3 for r in rank),
 strong_all4_zero_lag=sum(r['score']>=.3 and r['pair'][3]==0 for r in rank),
 strongest_single_month=max(ROWS,key=lambda r:abs(r['r_clean'])),inputs_sha256=HASHES,
 input_clock_note='Oct 2026 imported fixed UTC+02; selected candidates rerun before Oct25.',
 market_labels=MARKET_DESCRIPTIONS)
(HERE/'provenienz.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')

fmt=lambda v:format(v,'.5g').replace('.',',')
lines=['# Breite Frequenz-Marktdaten-Suche','',
 f"{len(ROWS):,} gültige Monats-/Wochenberechnungen, {len(rank):,} in vier Monaten auswertbare Kombinationen.".replace(',','.'),
 f"{len(freqs)} Frequenzgrößen und {len(markets)//5} Marktquellen mit je fünf festen Operatoren, fünf vordefinierte Zeitversätze.",
 'Keine Frequenzsteigungen, kein Markt-Markt-Paar. Vorzeichen oder absolute Höhe der Korrelation sind gleichermaßen relevant.','',
 '## Methode','',
 'Frequenz aus Minutenmitteln, je 15-Minuten-Intervall nur bei allen 15 vorhandenen Werten. Zusätzlich Ausreißer-/Abweichungsbeträge, '
 'Quantile, 20-/50-mHz-Überschreitungsanteile, Streuung, Spannweite, Viertelstunden-/Stundenrampen-bereinigte Unruhe sowie genau ein festes Stundenfenster. '
 'Marktoperatoren: Wert, Differenz, Betrag der Differenz, Stundenmittel und Abweichung von diesem Stundenmittel. '
 'Keine Suche nach mehreren numerischen Fensterwerten, Schwellen oder Koeffizienten.','',
 'Roh-r und r nach Abzug des mittleren monatlichen Tagesprofils von beiden Reihen werden getrennt berechnet. '
 'PV-haltige Quellen: Frequenzzeitpunkt UND Marktzeitpunkt müssen jeweils zwischen 06 und 20 Uhr lokaler Zeit liegen. '
 'Keine Lückeninterpolation. CE-Quellen sind je Quelle feste, teilweise unterschiedliche Meldesummen. '
 'Zusätzliche CE-PV-/Wind-/Pumpspeicher-Last-Verhältnisse sind Näherungen mit abweichenden Meldefußabdrücken; die offiziellen gemeinsamen Mixsummen werden bevorzugt.','',
 'Zeitversätze: −60, −15, 0, +15, +60 Minuten. Positiv bedeutet MARKT NACH FREQUENZ, also keine voraussagende Marktgröße. '
 'Dadurch erkennbare Regel-/Meldeverzögerungen dürfen nicht als Ursache der vorhergehenden Frequenz interpretiert werden. '
 'Ranking nach schwächstem |r| der vier Monate bei gleichem Vorzeichen; zusätzlich Rangwert der beiden 2025-Monate. '
 'Kein unabhängiger Bestätigungstest: das ganze Screening wird explorativ ausgewertet. Für Topkandidaten zudem Tagesmittel-Kontrolle und getrennte Monatshälften.','',
 '## Führende vielfältige Kombinationen','',
 '| Markt | Operator | Frequenzgröße | Marktversatz min | Jul25 | Okt25 | Jul26 | Okt26 | Bonn |',
 '|---|---|---|---:|---:|---:|---:|---:|---:|']
for r in selected:
 key,op,fn,lag=r['pair'];values={p['period']:p['r_clean'] for p in r['periods']}
 lines.append('| '+' | '.join([MARKET_DESCRIPTIONS[key],op,fn,str(lag)]+[fmt(values[p]) if p in values else '–' for p,_,_ in PERIODS])+' |')
lines+=['','## Grenzen','',
 'Viele Kombinationen sind algebraisch oder zeitlich eng verwandt. Die Anzahl ist keine Zahl unabhängiger Hypothesentests. '
 'Gleitende Fenster und Zeitreihen sind autokorreliert. Hohe Einzelmonatswerte und gepoolte Standortwechsel sind keine belastbaren Replikationen. '
 'Frequenzdaten unterhalb einer Minute sind nicht enthalten. Rampenkontrollen entfernen lineare Komponenten, aber nicht jede wechselnde Fahrplanwirkung. '
 'Regel- und Bilanzgrößen sind selbst durch den Netzzustand beeinflusst. Keine Kausal- oder Echtzeitprognosebehauptung.','',
 'Dateien: `alle_ergebnisse.csv.gz` vollständig; `ranking.json.gz` alle Viermonatskombinationen; `auswahl.json` detaillierte Kontrollen; '
 '`provenienz.json` Quellenhashes und Suchumfang. Reproduktion: `.venv\\Scripts\\python.exe analysis\\breite_suche\\frequenz\\suche.py`.']
(HERE/'BERICHT.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')

top=[];families=set()
for r in selected:
 family=r['pair'][0]
 if family in families:continue
 families.add(family);top.append(r)
 if len(top)==6:break
fig,ax=plt.subplots(figsize=(11,5),layout='constrained')
matrix=np.array([[p['r_clean'] for p in r['periods'][:4]] for r in top])
im=ax.imshow(matrix,cmap='RdBu_r',vmin=-.6,vmax=.6,aspect='auto')
ax.set_yticks(range(len(top)),[MARKET_DESCRIPTIONS[r['pair'][0]]+'\n'+r['pair'][1]+' · '+r['pair'][2]+' · '+str(r['pair'][3])+' min' for r in top],fontsize=8)
ax.set_xticks(range(4),['Juli 2025','Oktober 2025','Juli 2026','Oktober 2026'])
for (i,j),v in np.ndenumerate(matrix):ax.text(j,i,fmt(v),ha='center',va='center',fontsize=9,color='white' if abs(v)>.4 else '#222')
fig.colorbar(im,ax=ax,label='Pearson-r · Tagesprofil entfernt',shrink=.8,format=FuncFormatter(lambda v,p:fmt(v)))
fig.suptitle('Breite Frequenz-Marktdaten-Suche · vielfältige Spitzenkandidaten',x=.01,ha='left',fontsize=13)
fig.savefig(HERE/'vergleich.png',dpi=180);plt.close(fig)
print(json.dumps({k:v for k,v in summary.items() if k not in ['inputs_sha256','market_labels']},ensure_ascii=True),flush=True)
for r in selected[:8]:print(json.dumps(dict(pair=r['pair'],score=r['score'],rs=[p['r_clean'] for p in r['periods']]),ensure_ascii=True),flush=True)
