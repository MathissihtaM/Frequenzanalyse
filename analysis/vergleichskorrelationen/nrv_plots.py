"""Reproduce both NRV associations before/after pairwise monthly daily-profile removal."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json,csv
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter,MaxNLocator
HERE=Path(__file__).resolve().parent;DATA=HERE.parents[1]/'editor/web/public/lokal';TZ=ZoneInfo('Europe/Berlin')
PERIODS=[('Juli 2025','2025-06-30T22:00:00Z','2025-07-31T22:00:00Z'),('Oktober 2025','2025-09-30T22:00:00Z','2025-10-31T23:00:00Z'),('Juli 2026','2026-06-30T22:00:00Z','2026-07-31T22:00:00Z'),('Oktober 2026 · 1.–30.','2026-09-30T22:00:00Z','2026-10-30T22:00:00Z')]
def load(name):return json.loads((DATA/(name+'.json')).read_text(encoding='utf-8'))
def values(data):return {int(datetime.fromisoformat(t).timestamp()):v for t,v in data.items()}
nrv=values(load('nrv-op')['data']);doc=load('freq');freq=values(doc['data15Minute']);slope=values(doc['slope15PerMinute'])
reference=json.loads((HERE/'ohne_markttakt_ergebnisse.json').read_text(encoding='utf-8'))
def clean(v,groups):
    count=np.bincount(groups);total=np.bincount(groups,weights=v);return v-total[groups]/count[groups]
def r(a,b):return float(np.corrcoef(a,b)[0,1])
fmt=FuncFormatter(lambda v,p:format(v,'#.5g').rstrip('.').replace('.',','))
summaries=[];allpoints=[]
for name,target,scale,title,ylabel in [('steigung',slope,1000,'NRV-Änderung und Änderung der Frequenzsteigung','Δ Frequenzsteigung (mHz/min)'),('frequenz',freq,1000,'NRV-Änderung und Änderung der mittleren Frequenz','Δ Viertelstundenmittel der Frequenz (mHz)')]:
    datasets=[]
    for period,start,end in PERIODS:
        lo=int(datetime.fromisoformat(start).timestamp());hi=int(datetime.fromisoformat(end).timestamp());ts=np.arange(lo,hi-900,900)
        good=[int(t) for t in ts if all(k in src for src in [nrv,target] for k in [int(t),int(t+900)])]
        x=np.array([nrv[t+900]-nrv[t] for t in good]);y=np.array([(target[t+900]-target[t])*scale for t in good]);groups=np.array([datetime.fromtimestamp(t,TZ).hour*4+datetime.fromtimestamp(t,TZ).minute//15 for t in good])
        a,b=clean(x,groups),clean(y,groups)
        key='Oktober 2026' if period.startswith('Oktober 2026') else period
        ref=next(q for q in reference if q['period']==key and q['market']=='NRV-Saldo · betrieblich' and q['market_operator']=='Δ vorwärts' and q['frequency']==('Blocksteigung' if name=='steigung' else 'f − 50 Hz') and q['frequency_operator']=='Δ vorwärts')
        assert len(good)==ref['n'];np.testing.assert_allclose([r(x,y),r(a,b)],[ref['r'],ref['r_without_daily_profile']],atol=1e-12)
        datasets.append((period,x,y,a,b));summaries.append(dict(pair=name,period=period,n=len(x),r_raw=r(x,y),r_clean=r(a,b)))
        for i,t in enumerate(good):allpoints.append(dict(pair=name,period=period,utc=datetime.fromtimestamp(t,ZoneInfo('UTC')).isoformat(),x_nrv_MW=float(x[i]),y=float(y[i]),x_clean_MW=float(a[i]),y_clean=float(b[i])))
    fig,axes=plt.subplots(4,2,figsize=(11.5,12.5),layout='constrained',sharex=True,sharey=True)
    xmax=max(np.max(np.abs(v)) for _,x,y,a,b in datasets for v in [x,a])*1.06
    ymax=max(np.max(np.abs(v)) for _,x,y,a,b in datasets for v in [y,b])*1.06
    for row,(period,x,y,a,b) in enumerate(datasets):
        for col,(xx,yy,color) in enumerate([(x,y,'#39758a'),(a,b,'#9b6b32')]):
            ax=axes[row,col];ax.scatter(xx,yy,s=5,alpha=.25,color=color,edgecolors='none',rasterized=True)
            coeff=np.polyfit(xx,yy,1);grid=np.array([-xmax,xmax]);ax.plot(grid,np.polyval(coeff,grid),color='#263f3b',lw=1.3)
            ax.axhline(0,color='#9da9a3',lw=.6);ax.axvline(0,color='#9da9a3',lw=.6)
            ax.set_title(f'{period}  ·  r = {format(r(xx,yy),"#.5g").replace(".",",")}  ·  n = {len(xx)}',loc='left',fontsize=9,pad=8)
            ax.set_xlim(-xmax,xmax);ax.set_ylim(-ymax,ymax);ax.tick_params(labelbottom=True,labelleft=True,labelsize=8)
            ax.xaxis.set_major_locator(MaxNLocator(5));ax.yaxis.set_major_locator(MaxNLocator(5));ax.xaxis.set_major_formatter(fmt);ax.yaxis.set_major_formatter(fmt)
            ax.spines[['top','right']].set_visible(False);ax.grid(color='#e1e6e2',lw=.5);ax.set_axisbelow(True)
    fig.suptitle(title+'\nLinks: vor Bereinigung   ·   Rechts: mittleres Tagesprofil abgezogen',x=.01,ha='left',fontsize=14)
    fig.supxlabel('Δ NRV-Saldo (MW) · rechts Abweichung vom typischen Tagesprofil',fontsize=10)
    fig.supylabel(ylabel,fontsize=10)
    fig.savefig(HERE/f'nrv_{name}_vor_nach.png',dpi=180);fig.savefig(HERE/f'nrv_{name}_vor_nach.svg');plt.close(fig)
(HERE/'nrv_vor_nach_kennzahlen.json').write_text(json.dumps(summaries,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
with (HERE/'nrv_vor_nach_punkte.csv').open('w',encoding='utf-8-sig',newline='') as file:
    writer=csv.DictWriter(file,fieldnames=allpoints[0]);writer.writeheader();writer.writerows(allpoints)
print('Eight monthly pairs reproduced before/after cleaning; all match the screening results.')
