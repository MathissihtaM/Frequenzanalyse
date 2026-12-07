"""Independent, day-block-bootstrap check of the strongest national candidate."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json,gzip,os
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
PERIODS=[('Juli 2025','2025-06-30T22:00Z','2025-07-31T22:00Z'),
    ('Oktober 2025','2025-09-30T22:00Z','2025-10-31T23:00Z'),
    ('Juli 2026','2026-06-30T22:00Z','2026-07-31T22:00Z'),
    ('Oktober 2026','2026-09-30T22:00Z','2026-10-30T22:00Z'),
    ('Bonn November 2026','2026-11-08T23:00Z','2026-11-15T23:00Z')]
with gzip.open(HERE/'auswahl_eingangsdaten.json.gz','rt',encoding='utf-8') as file:market=json.load(file)['NL | Bilanzsaldo']
freq=json.loads((ROOT/'editor/web/public/lokal/freq.json').read_text(encoding='utf-8'))['data']
epoch=lambda s:int(datetime.fromisoformat(s).timestamp())
market={epoch(t):v for t,v in market.items()};freq={epoch(t):v for t,v in freq.items()}
def res(a,g):return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
def twoway(a,s,d):
    a=a.copy()
    for _ in range(80):
        before=a.copy();a=res(res(a,s),d)
        if max(abs(a-before))<1e-10:break
    return a
def corr(a,b):return float(np.corrcoef(a,b)[0,1])
def bootstrap(a,b,slot,days):
    _,di=np.unique(days,return_inverse=True);nd=di.max()+1
    stats=np.zeros((6,nd,96))
    for k,v in enumerate([np.ones(len(a)),a,b,a*a,b*b,a*b]):np.add.at(stats[k],(di,slot),v)
    rng=np.random.default_rng(20261207)
    weights=rng.multinomial(nd,np.full(nd,1/nd),size=2000)
    n,sx,sy,sxx,syy,sxy=np.einsum('bd,kds->kbs',weights,stats)
    safe=np.where(n>0,n,1)
    r=(sxy-sx*sy/safe).sum(axis=1)/np.sqrt((sxx-sx*sx/safe).sum(axis=1)*(syy-sy*sy/safe).sum(axis=1))
    return np.quantile(r,[.025,.975]).tolist()
rows=[];plotdata=[]
rank=json.loads((HERE/'ranking.json').read_text(encoding='utf-8'))
for period,start,end in PERIODS:
    ts=np.arange(epoch(start),epoch(end),900)
    minute=np.array([[freq.get(int(t+j*60),np.nan) for j in range(15)] for t in ts])
    x=np.array([market.get(int(t),np.nan) for t in ts]);level=(minute.mean(axis=1)-50)*1000
    hr=np.full_like(minute,np.nan)
    for h in np.unique(ts//3600):
        ix=np.where(ts//3600==h)[0]
        if len(ix)!=4 or not np.isfinite(minute[ix]).all():continue
        v=minute[ix].ravel();t=np.arange(60)-29.5
        hr[ix]=(v-v.mean()-t*(t@(v-v.mean()))/(t@t)).reshape(4,15)
    local=[datetime.fromtimestamp(int(t),ZoneInfo('Europe/Berlin')) for t in ts]
    slots=np.array([t.hour*4+t.minute//15 for t in local]);days=np.array([t.date().toordinal() for t in local]);days-=min(days)
    for fn,y in [('Frequenzniveau',level),('Niveau ohne Stundenrampe',hr.mean(axis=1)*1000)]:
        ok=np.isfinite(x)&np.isfinite(y);a,b=x[ok],y[ok];s,d=slots[ok],days[ok]
        ar,br=res(a,s),res(b,s);r=corr(ar,br)
        reference=next(z for z in rank if z['pair']==['NL','Bilanzsaldo','Wert',fn])
        expected=next(z for z in reference['periods'] if z['period']==period)
        assert abs(r-expected['r_clean'])<1e-12 and int(ok.sum())==expected['n']
        halves=[]
        for half in [ts[ok]<(epoch(start)+epoch(end))/2,ts[ok]>=(epoch(start)+epoch(end))/2]:
            halves.append(corr(res(a[half],s[half]),res(b[half],s[half])))
        before=ts[ok]<epoch('2026-10-24T22:00Z')
        rows.append(dict(period=period,frequency=fn,n=len(a),r_raw=corr(a,b),r_clean=r,
            r_clock_and_day=corr(twoway(a,s,d),twoway(b,s,d)),r_halves=halves,
            r_before_dst=corr(res(a[before],s[before]),res(b[before],s[before])) if period=='Oktober 2026' else None,
            day_bootstrap_95pct=bootstrap(a,b,s,d)))
        if not period.startswith('Bonn') and fn=='Niveau ohne Stundenrampe':plotdata.append((period,ar,br,r))
fmt=lambda v:format(v,'.5g').replace('.',',')
fig,axes=plt.subplots(2,2,figsize=(10,7),layout='constrained')
for ax,(period,x,y,r) in zip(axes.flat,plotdata):
    ax.hexbin(x,y,gridsize=35,cmap='Blues',mincnt=1,linewidths=0)
    m,b=np.polyfit(x,y,1);a=np.array([min(x),max(x)]);ax.plot(a,m*a+b,color='#9c593d',lw=1.5)
    ax.set_title(period+' · r = '+fmt(r),loc='left',fontsize=11)
    ax.set_xlabel('NL-Bilanzsaldo · Abweichung vom Tagesprofil (MW)',fontsize=8)
    ax.set_ylabel('Frequenz ohne Stundenrampe\nAbweichung vom Tagesprofil (mHz)',fontsize=8)
    ax.xaxis.set_major_formatter(FuncFormatter(lambda x,p:fmt(x)));ax.yaxis.set_major_formatter(FuncFormatter(lambda x,p:fmt(x)))
    ax.spines[['top','right']].set_visible(False)
fig.suptitle('Niederländischer Bilanzsaldo und Netzfrequenz',ha='left',x=.01,fontsize=14)
fig.savefig(HERE/'nl_bilanzsaldo.png',dpi=180);plt.close(fig)
(HERE/'kontrolle_nl.json').write_text(json.dumps(dict(independent_recalculation_agrees=True,
    bootstrap_note='2000 local-calendar-day resamples; monthly daily profiles refitted, no correction for screening selection.',
    rows=rows),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(rows,ensure_ascii=True))
