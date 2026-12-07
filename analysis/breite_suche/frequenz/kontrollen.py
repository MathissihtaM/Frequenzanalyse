"""Independent focused checks of diverse zero-lag and strong single-month findings."""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json,gzip,hashlib
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter,MaxNLocator
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[2];DATA=ROOT/'editor/web/public/lokal'
TZ=ZoneInfo('Europe/Berlin')
PERIODS=[('Juli 2025','2025-06-30T22:00Z','2025-07-31T22:00Z'),('Oktober 2025','2025-09-30T22:00Z','2025-10-31T23:00Z'),('Juli 2026','2026-06-30T22:00Z','2026-07-31T22:00Z'),('Oktober 2026','2026-09-30T22:00Z','2026-10-30T22:00Z'),('Bonn November 2026','2026-11-08T23:00Z','2026-11-15T23:00Z')]
def load(key):return {int(datetime.fromisoformat(t).timestamp()):v for t,v in json.loads((DATA/(key+'.json')).read_text(encoding='utf-8'))['data'].items()}
RAW={k:load(k) for k in ['freq','ce-residuallast','ce-pumpspeicher','solar','onshore','offshore','ce-bilanzsaldo']}
def mean1(a):return np.stack([a]+[np.r_[np.full(i,np.nan),a[:-i]] for i in range(1,4)]).mean(axis=0)
def corr(a,b):
 a=a-a.mean();b=b-b.mean();den=np.sqrt((a@a)*(b@b));return float(a@b/den) if den>1e-10 else None
def res(a,g):return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
def twoway(a,g,days):
 _,di=np.unique(days,return_inverse=True);a=a.copy()
 for _ in range(100):
  old=a.copy();a=res(res(a,g),di)
  if np.max(abs(a-old))<1e-9:break
 return a
def boot(a,b,g,days):
 _,di=np.unique(days,return_inverse=True);nd=di.max()+1;s=np.zeros((6,nd,96))
 for k,v in enumerate((np.ones(len(a)),a,b,a*a,b*b,a*b)):np.add.at(s[k],(di,g),v)
 w=np.random.default_rng(20261207).multinomial(nd,np.full(nd,1/nd),size=1000)
 n,sx,sy,sxx,syy,sxy=np.einsum('bd,kds->kbs',w,s);safe=np.where(n>0,n,1)
 r=(sxy-sx*sy/safe).sum(axis=1)/np.sqrt((sxx-sx*sx/safe).sum(axis=1)*(syy-sy*sy/safe).sum(axis=1))
 return np.quantile(r,[.025,.975]).tolist()
def shift(a,lag):
 k=lag//15
 return a if not k else (np.r_[a[k:],np.full(k,np.nan)] if k>0 else np.r_[np.full(-k,np.nan),a[:k]])
SPECS=[('CE Residuallast / Streuung','ce-residuallast','Betrag der Differenz','Streuung · Mittel 1 h',0,True),
 ('CE Residuallast / rampenfreie Unruhe','ce-residuallast','Betrag der Differenz','Unruhe ohne Viertelstundenrampe · Mittel 1 h',0,True),
 ('CE Pumpspeicher / rampenfreie Unruhe','ce-pumpspeicher','Betrag der Differenz','Unruhe ohne Viertelstundenrampe · Mittel 1 h',0,False),
 ('CE Bilanzsaldo / mittlere Frequenz','ce-bilanzsaldo','Wert','Niveau · Mittel 1 h',0,False),
 ('DE PV / Streuung','solar','Mittel 1 h','Streuung · Mittel 1 h',0,True),
 ('Bonn-Einzelbefund Wind+PV','de-berechnet-wind-pv','Mittel 1 h','Unruhe ohne Viertelstundenrampe · Mittel 1 h',-60,True)]
ROWS=[];FIGDATA={}
for period,start,end in PERIODS:
 lo,hi=[int(datetime.fromisoformat(t).timestamp()) for t in (start,end)];t=np.arange(lo,hi,900)
 local=[datetime.fromtimestamp(int(v),TZ) for v in t];g=np.array([v.hour*4+v.minute//15 for v in local]);days=np.array([v.date().isoformat() for v in local]);day=(g>=24)&(g<80)
 align=lambda key:np.array([RAW[key].get(int(v),np.nan) for v in t])
 m=np.array([[RAW['freq'].get(int(v+j*60),np.nan) for j in range(15)] for v in t]);v=(m-50)*1000
 x=np.arange(15)-7;c=v-v.mean(axis=1,keepdims=True);e=c-(c@x/(x@x))[:,None]*x
 fs={'Streuung · Mittel 1 h':mean1(v.std(axis=1)),
  'Unruhe ohne Viertelstundenrampe · Mittel 1 h':mean1(np.sqrt((e*e).mean(axis=1))),
  'Niveau · Mittel 1 h':mean1(v.mean(axis=1))}
 for name,key,op,fn,lag,pv in SPECS:
  a=align(key) if key in RAW else align('solar')+align('onshore')+align('offshore')
  a=mean1(a) if op=='Mittel 1 h' else (np.r_[np.nan,abs(np.diff(a))] if op=='Betrag der Differenz' else a)
  a=shift(a,lag);b=fs[fn];ok=np.isfinite(a)&np.isfinite(b)
  if pv:ok &=day&(shift(day.astype(float),lag)==1)
  av,bv=a[ok],b[ok];ar,br=res(av,g[ok]),res(bv,g[ok])
  halves=[]
  for half in [t<(t[0]+t[-1])/2,t>=(t[0]+t[-1])/2]:
   good=ok&half;halves.append(corr(res(a[good],g[good]),res(b[good],g[good])))
  row=dict(name=name,period=period,market=key,operator=op,frequency=fn,market_lag_minutes=lag,n=int(ok.sum()),
   r_raw=corr(av,bv),r_clean=corr(ar,br),r_within_day=corr(twoway(av,g[ok],days[ok]),twoway(bv,g[ok],days[ok])),
   r_first_second_half=halves,day_bootstrap_95pct=boot(av,bv,g[ok],days[ok]))
  if period=='Oktober 2026':
   good=ok&(t<int(datetime.fromisoformat('2026-10-24T22:00Z').timestamp()));row['r_before_dst']=corr(res(a[good],g[good]),res(b[good],g[good]))
  ROWS.append(row)
  if name.startswith('CE Residuallast'):FIGDATA[(name,period)]=(ar,br)

rank=json.load(gzip.open(HERE/'ranking.json.gz','rt',encoding='utf-8'))
for row in ROWS:
 spec=(row['market'],row['operator'],row['frequency'],row['market_lag_minutes'])
 original=next(r for r in rank if tuple(r['pair'])==spec)
 assert abs(original['r_by_period'][row['period']]-row['r_clean'])<1e-12
prov=json.loads((HERE/'provenienz.json').read_text(encoding='utf-8'))
for key,expected in prov['inputs_sha256'].items():assert hashlib.sha256((DATA/(key+'.json')).read_bytes()).hexdigest()==expected
(HERE/'kontrollen.json').write_text(json.dumps(ROWS,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
with gzip.open(HERE/'nullversatz_ranking.json.gz','wt',encoding='utf-8') as file:json.dump([r for r in rank if r['pair'][3]==0],file,ensure_ascii=False,separators=(',',':'),allow_nan=False)
fmt=lambda v:format(v,'.5g').replace('.',',')
lines=['# Frequenz: Hauptbefunde und stärkere Einzelmonate','',
 '**Keine Kombination erreicht nach Tagesprofilbereinigung durchgängig |r| ≥ 0,3 in allen vier Monaten.** '
 'Dies gilt sowohl für die Nullversatzsuche als auch für alle fünf vordefinierten Zeitversätze. '
 'Einzelne Monate und die kurze Bonner Woche liefern dennoch höhere Werte; sie werden unten transparent gezeigt.','',
 '## Vielfältige Nullversatzkandidaten','',
 '| Markt | Operator | Frequenzgröße | Jul25 | Okt25 | Jul26 | Okt26 | Bonn |',
 '|---|---|---|---:|---:|---:|---:|---:|']
seen=set()
for r in rank:
 key,op,fn,lag=r['pair']
 if lag!=0:continue
 family=('CE Bilanz' if key.startswith('ce-bilanz') else 'DE NRV' if key.startswith('nrv-') or key=='de-nrv-lastanteil' else
  'CE AEP' if key.startswith('ce-aep') else 'CE Pumpspeicher' if 'pumpspeicher' in key and key.startswith('ce-') else
  'DE Pumpspeicher' if 'pumpspeicher' in key else key)
 if family in seen:continue
 seen.add(family)
 values=r['r_by_period'];label=prov['market_labels'][key]
 lines.append('| '+' | '.join([label,op,fn]+[fmt(values[p]) if p in values else '–' for p,_,_ in PERIODS])+' |')
 if len(seen)==10:break
lines+=['','## Vertiefte Kontrollen','',
 'Alle Werte unten haben das mittlere lokale Tagesprofil beider Reihen entfernt. '
 'PV-haltige Paare sind auf beiden Zeitachsen auf 06–20 Uhr begrenzt. '
 'Die Kontroll-JSON enthält zusätzlich Abzug individueller Tagesmittel, erste/zweite Monatshälfte, '
 '95%-Tages-Blockbootstrap und Oktober-2026-Sensitivität vor der Zeitumstellung.','',
 '| Kandidat | Jul25 | Okt25 | Jul26 | Okt26 | Bonn |',
 '|---|---:|---:|---:|---:|---:|']
for name,*_ in SPECS:
 values={r['period']:r['r_clean'] for r in ROWS if r['name']==name}
 lines.append('| '+name+' | '+' | '.join(fmt(values[p]) for p,_,_ in PERIODS)+' |')
lines+=['','Die höhere Korrelation der Residuallaständerungen mit geglätteter Frequenzstreuung variiert deutlich zwischen den Monaten. '
 'Nach Entfernung der individuell linearen Viertelstundenrampen bleibt in beiden Oktobermonaten ein klarer Zusammenhang übrig; '
 'im Juli 2026 verschwindet er vollständig. Er wird daher als saisonaler bzw. zeitabhängiger Kandidat geführt, nicht als ganzjährig replizierter Zusammenhang. '
 'Die Kontrolle entfernt lineare Rampen, aber nicht jede nichtlineare oder wechselnde Fahrplanwirkung. '
 'Die hohe Wind/PV-Korrelation in Bonn stammt aus nur einer Woche, sinkt beim zusätzlichen Abzug individueller Tagesmittel auf 0,12949 '
 'und bleibt in den vier Monatsreihen schwach.','',
 'Die vollständige Suche enthält 169.620 Berechnungen, 33.220 Viermonatskombinationen. '
 'Alle Zahlen sind explorativ; verwandte Operatoren, überlappende Fenster und Zeitversätze sind keine unabhängigen Versuche. '
 'Primäre Nullversatzrangfolge: `nullversatz_ranking.json.gz`. Unabhängig nachgerechnete Kontrollen: `kontrollen.json`. '
 'Reproduktion nach der Hauptsuche: `.venv\\Scripts\\python.exe analysis\\breite_suche\\frequenz\\kontrollen.py`.']
(HERE/'HAUPTBEFUNDE.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
fig,axes=plt.subplots(2,4,figsize=(14,6),layout='constrained')
for i,name in enumerate(['CE Residuallast / Streuung','CE Residuallast / rampenfreie Unruhe']):
 for j,(period,_,_) in enumerate(PERIODS[:4]):
  ax=axes[i,j];a,b=FIGDATA[(name,period)];ax.hexbin(a,b,gridsize=28,mincnt=1,cmap='Blues',linewidths=0)
  mm,cc=np.polyfit(a,b,1);xx=np.array([a.min(),a.max()]);ax.plot(xx,mm*xx+cc,color='#a35b3f',lw=1.3)
  ax.set_title(period+' · r = '+fmt(corr(a,b)),loc='left',fontsize=9)
  ax.set_xlabel('|Δ Residuallast| (MW)\nTagesprofil entfernt',fontsize=8)
  ax.set_ylabel(('Streuung' if i==0 else 'Unruhe ohne 15-min-Rampe')+'\n1-h-Mittel (mHz)',fontsize=8)
  ax.tick_params(labelsize=8);ax.spines[['top','right']].set_visible(False)
  ax.xaxis.set_major_locator(MaxNLocator(4));ax.yaxis.set_major_locator(MaxNLocator(5))
  ax.xaxis.set_major_formatter(FuncFormatter(lambda v,p:fmt(v)));ax.yaxis.set_major_formatter(FuncFormatter(lambda v,p:fmt(v)))
fig.suptitle('CE-Residuallaständerung und Frequenzunruhe · gleicher Zeitpunkt',x=.01,ha='left',fontsize=13)
fig.savefig(HERE/'residuallast_kontrolle.png',dpi=180);plt.close(fig)
print('Independent recalculation agrees for',len(ROWS),'rows; all source hashes unchanged.')
for name,*_ in SPECS:
 print(json.dumps({name:[dict(period=r['period'],r=r['r_clean'],within_day=r['r_within_day'],halves=r['r_first_second_half'],ci=r['day_bootstrap_95pct']) for r in ROWS if r['name']==name]},ensure_ascii=True))
