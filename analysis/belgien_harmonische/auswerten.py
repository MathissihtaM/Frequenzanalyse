"""Belgian metrics and DE->BE measured physical flows vs local power harmonics.

No market-market analysis. Separate noncontemporaneous campaigns; fixed windows.
"""
import os
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
os.environ.setdefault('OMP_NUM_THREADS','1')
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from collections import defaultdict
import json,gzip,csv,hashlib,sys
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter

HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1]
LOCAL=ROOT/'editor/web/public/lokal';TZ=ZoneInfo('Europe/Berlin')
PERIODS=[('Mainz','mainz','2026-09-30T22:00Z','2026-10-30T22:00Z'),
         ('Bonn','bonn','2026-11-08T23:00Z','2026-11-15T23:00Z')]
epoch=lambda s:int(datetime.fromisoformat(s).timestamp())
fmt=lambda v:'–' if v is None else format(v,'.5g').replace('.',',')
HASHES={};LABELS={};UNITS={};RAW={}
def loadlocal(key):
    p=LOCAL/(key+'.json');b=p.read_bytes();HASHES[str(p.relative_to(ROOT))]=hashlib.sha256(b).hexdigest()
    d=json.loads(b);LABELS[key]=d['title'];UNITS[key]=d['unit']
    return {epoch(t):float(v) for t,v in d['data'].items() if isinstance(v,(int,float)) and np.isfinite(v)}
for key in [f'h{i}' for i in range(51)]+['thd','spannung']:
    RAW[key]=loadlocal(key)
LABELS['spannung']='Spannung L1–N'
snapshot=ROOT/'analysis/breite_suche/harmonische/marktdaten.json.gz'
HASHES[str(snapshot.relative_to(ROOT))]=hashlib.sha256(snapshot.read_bytes()).hexdigest()
market=json.loads(gzip.decompress(snapshot.read_bytes()))
for key,data in market['data'].items():
    if key.startswith('BE:') or key=='DE_LU:load':
        RAW[key]={int(t):float(v) for t,v in data.items()}
        LABELS[key]=market['labels'][key].replace('DE_LU','DE');UNITS[key]=market['units'][key]
ROWS=[];AUDIT=[];SETS={};FLOW_AUDIT={}

def corr(a,b):
    if len(a)<60:return None
    a=a-a.mean();b=b-b.mean();den=np.linalg.norm(a)*np.linalg.norm(b)
    return float(a@b/den) if den>1e-12 else None
def res(a,g):return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
def clean(a,s,d):
    _,di=np.unique(d,return_inverse=True);r=a.copy()
    for _ in range(60):
        old=r.copy();r=res(res(r,s),di)
        if np.max(abs(r-old))<1e-10:break
    return r
def operations(a):
    w=np.stack([a]+[np.r_[np.full(i,np.nan),a[:-i]] for i in [1,2,3]])
    delta=np.r_[np.nan,np.diff(a)]
    return {'Wert':a,'Betrag':abs(a),'Differenz':delta,'Betrag Differenz':abs(delta),
            'Mittel 1h':w.mean(axis=0),'Minimum 1h':w.min(axis=0)}
def day_bootstrap(a,b,s,d,reps=500):
    dates=np.unique(d);ix=[np.where(d==day)[0] for day in dates]
    rng=np.random.default_rng(20261208);out=[]
    for _ in range(reps):
        ids=np.concatenate([ix[j] for j in rng.integers(0,len(dates),len(dates))])
        r=corr(clean(a[ids],s[ids],d[ids]),clean(b[ids],s[ids],d[ids]))
        if r is not None:out.append(r)
    return np.quantile(out,[.025,.975]).tolist()

for name,filekey,start,end in PERIODS:
    idx=np.arange(epoch(start),epoch(end),900)
    local=[datetime.fromtimestamp(int(t),TZ) for t in idx]
    slots=np.array([t.hour*4+t.minute//15 for t in local]);days=np.array([t.date().toordinal() for t in local])
    daytime=(slots>=24)&(slots<80);halves=[idx<(epoch(start)+epoch(end))/2,idx>=(epoch(start)+epoch(end))/2]
    before=idx<epoch('2026-10-24T22:00Z')
    def align(raw):return np.array([raw.get(int(t),np.nan) for t in idx])
    flowpath=HERE/(filekey+'_grenzen.json.gz');body=flowpath.read_bytes()
    HASHES[str(flowpath.relative_to(ROOT))]=hashlib.sha256(body).hexdigest()
    flowrows=json.loads(gzip.decompress(body));border=defaultdict(dict)
    for row in flowrows:
        assert row['resolutioncode']=='PT15M'
        if row['physicalflowatborder'] is not None:
            t=epoch(row['datetime']);area=row['controlarea']
            assert t not in border[area]
            # Elia publishes exports FROM BE; reverse sign for imports TO BE.
            border[area][t]=-float(row['physicalflowatborder'])
    assert set(border)=={'Germany','Luxembourg','France','Netherlands','UnitedKingdom'}
    for area,values in border.items():
        key='flow:'+area;LABELS[key]={'Germany':'Physischer Fluss DE→BE','Luxembourg':'Physischer Fluss LU→BE','France':'Physischer Fluss FR→BE','Netherlands':'Physischer Fluss NL→BE','UnitedKingdom':'Physischer Fluss UK→BE'}[area];UNITS[key]='MW'
    ms={k:align(v) for k,v in RAW.items() if k.startswith('BE:')}
    ms.update({'flow:'+area:align(values) for area,values in border.items()})
    ms['flow:total']=sum(ms['flow:'+area] for area in border)
    LABELS['flow:total']='Physischer Nettoimport Belgien · alle fünf Grenzen';UNITS['flow:total']='MW'
    ms['flow:others']=ms['flow:total']-ms['flow:Germany']
    LABELS['flow:others']='Nettoimport BE ohne DE-Grenze';UNITS['flow:others']='MW'
    # Validate direct Germany border magnitude against measured ALEGrO line magnitude.
    apath=HERE/(filekey+'_alegro_betrag.json.gz');abody=apath.read_bytes()
    HASHES[str(apath.relative_to(ROOT))]=hashlib.sha256(abody).hexdigest()
    alegro={epoch(r['datetime']):r['physicalflow'] for r in json.loads(gzip.decompress(abody)) if r['physicalflow'] is not None}
    av=align(alegro);f=ms['flow:Germany'];good=np.isfinite(f)&np.isfinite(av)
    FLOW_AUDIT[name]=dict(expected_quarters=len(idx),available_by_border={k:len(v) for k,v in border.items()},
        positive_direction='DE to BE',min_MW=float(np.nanmin(f)),max_MW=float(np.nanmax(f)),
        import_to_BE_quarters=int(np.sum(f>0)),export_from_BE_quarters=int(np.sum(f<0)),
        alegro_magnitude_comparison=dict(n=int(good.sum()),r=corr(abs(f[good]),av[good]),mean_abs_difference_MW=float(np.mean(abs(abs(f[good])-av[good])))))
    nets={}
    for key in [f'h{i}' for i in range(51)]+['thd','spannung']:
        a=align(RAW[key]);v=a[np.isfinite(a)]
        nz=float(np.mean(v!=0)) if len(v) else 0;distinct=len(np.unique(v))
        eligible=key!='h1' and distinct>=10 and np.std(v)>1e-12 and (not key.startswith('h') or nz>=.05)
        AUDIT.append(dict(site=name,key=key,n=len(v),distinct=distinct,nonzero_fraction=nz,eligible=bool(eligible)))
        if eligible:nets[key]=a
    mx={(key,op):v for key,a in ms.items() for op,v in operations(a).items()}
    ny={(key,op):v for key,a in nets.items() for op,v in operations(a).items() if op not in ['Betrag Differenz','Minimum 1h']}
    SETS[name]=(idx,slots,days,daytime,mx,ny,align(RAW['DE_LU:load']))
    cache={}
    def prepared(a,mask,token):
        ck=(token,mask.tobytes())
        if ck not in cache:
            x=a[mask];s,d=slots[mask],days[mask]
            parts=[]
            for h in halves:
                g=mask&h;parts.append(clean(a[g],slots[g],days[g]) if g.sum()>=60 else None)
            dst=clean(a[mask&before],slots[mask&before],days[mask&before]) if name=='Mainz' and (mask&before).sum()>=200 else None
            cache[ck]=(x,res(x,s),clean(x,s,d),parts,dst)
        return cache[ck]
    for (mk,mo),a in mx.items():
        pv=any(k in mk for k in ['B16','PV','Residuallast'])
        for (nk,no),b in ny.items():
            valid=np.isfinite(a)&np.isfinite(b)&(daytime if pv else True)
            if valid.sum()<200:continue
            aa=prepared(a,valid,('m',mk,mo));bb=prepared(b,valid,('n',nk,no))
            r=corr(aa[0],bb[0]);rc=corr(aa[1],bb[1]);rt=corr(aa[2],bb[2])
            if None in [r,rc,rt]:continue
            hs=[corr(x,y) if x is not None and y is not None else None for x,y in zip(aa[3],bb[3])]
            ROWS.append(dict(site=name,market=mk,market_op=mo,network=nk,network_op=no,pv_06_20=pv,
                n=int(valid.sum()),r_raw=r,r_clock=rc,r_clean=rt,r_halves=hs,
                r_before_dst=corr(aa[4],bb[4]) if aa[4] is not None and bb[4] is not None else None))
    print(name,len(ROWS),'cumulative comparisons',flush=True)

def get(site,mk,mo,nk,no):
    return next((r for r in ROWS if (r['site'],r['market'],r['market_op'],r['network'],r['network_op'])==(site,mk,mo,nk,no)),None)

# Primary flow: direct signed and absolute flow against harmonic magnitudes, no smoothing.
PRIMARY=[]
old_primary={}
if '--reuse-bootstrap' in sys.argv and (HERE/'primaer_fluss.json').exists() and json.loads((HERE/'provenienz.json').read_text(encoding='utf-8'))['inputs_sha256']==HASHES:
    old_primary={(r['site'],r['market_op'],r['network']):r for r in json.loads((HERE/'primaer_fluss.json').read_text(encoding='utf-8'))}
for name,_,_,_ in PERIODS:
    idx,s,d,day,mx,ny,_=SETS[name]
    for key in ['h3','h5','h7','h11','h13','h17','h19','thd']:
        for op in ['Wert','Betrag']:
            no='Wert' if key=='thd' else 'Betrag'
            row=get(name,'flow:Germany',op,key,no)
            if row is None:continue
            previous=old_primary.get((name,op,key))
            if previous and previous['n']==row['n'] and abs(previous['r_clean']-row['r_clean'])<1e-12:
                for field in ['day_bootstrap_95pct','leave_day_out_range','by_flow_direction']:row[field]=previous[field]
                PRIMARY.append(row);continue
            a,b=mx[('flow:Germany',op)],ny[(key,no)];ok=np.isfinite(a)&np.isfinite(b)
            row['day_bootstrap_95pct']=day_bootstrap(a[ok],b[ok],s[ok],d[ok])
            omitted=[]
            for date in np.unique(d[ok]):
                z=ok&(d!=date);omitted.append(corr(clean(a[z],s[z],d[z]),clean(b[z],s[z],d[z])))
            row['leave_day_out_range']=[min(v for v in omitted if v is not None),max(v for v in omitted if v is not None)]
            # Direction-stratified association reduces regime-switch interpretation.
            strata={}
            f=mx[('flow:Germany','Wert')]
            for label,sign in [('DE to BE',f>0),('BE to DE',f<0)]:
                z=ok&sign
                strata[label]=dict(n=int(z.sum()),r_clean=corr(clean(a[z],s[z],d[z]),clean(b[z],s[z],d[z])) if z.sum()>=100 else None)
            row['by_flow_direction']=strata;PRIMARY.append(row)

# Exact common-channel site comparison with separate-date bootstrap intervals.
SITE=[]
for key in ['h5','h7','thd']:
    for op in ['Wert','Betrag']:
        rows=[r for r in PRIMARY if r['network']==key and r['market_op']==op]
        if len(rows)==2:SITE.append(dict(network=key,flow_operator=op,sites=rows,
            note='Difference between noncontemporaneous campaigns; site and month cannot be separated.'))

# Partial controls: direct flow and the previously found Belgian-price/H11 case.
PARTIAL=[]
for name,_,_,_ in PERIODS:
    idx,s,d,day,mx,ny,de_load=SETS[name]
    voltage=operations(np.array([RAW['spannung'].get(int(t),np.nan) for t in idx]))['Mittel 1h']
    tests=[('flow:Germany',op,nk,no) for nk in ['h5','h7','h11'] for op in ['Wert','Betrag'] for no in ['Betrag','Mittel 1h']]
    tests.append(('BE:balancing_price_A04','Minimum 1h','h11','Mittel 1h'))
    for mk,mo,nk,no in tests:
        if (mk,mo) not in mx or (nk,no) not in ny:continue
        a,b=mx[(mk,mo)],ny[(nk,no)]
        controls={'DE Last':de_load,'BE Last':mx.get(('BE:load','Wert'),np.full(len(idx),np.nan)),
            'Spannung Mittel 1h':voltage,'BE Ausgleichsenergiepreis':mx.get(('BE:balancing_price_A04','Minimum 1h'),np.full(len(idx),np.nan)),
            'DE→BE signiert':mx[('flow:Germany','Wert')],'DE→BE Betrag':mx[('flow:Germany','Betrag')]}
        cases=[['DE Last','BE Last','Spannung Mittel 1h']]
        if mk=='flow:Germany':cases.append(cases[0]+['BE Ausgleichsenergiepreis'])
        else:cases.append(cases[0]+['DE→BE signiert','DE→BE Betrag'])
        for keys in [[],*cases]:
            if keys:ok=np.isfinite(np.stack([a,b]+[controls[k] for k in keys])).all(axis=0)
            else:ok=np.isfinite(a)&np.isfinite(b)
            if ok.sum()<200:continue
            av,bv=clean(a[ok],s[ok],d[ok]),clean(b[ok],s[ok],d[ok])
            same_sample_baseline=corr(av,bv)
            if keys:
                cs=[clean(controls[k][ok],s[ok],d[ok]) for k in keys]
                cs=[(v-v.mean())/v.std() for v in cs if np.std(v)>1e-12]
                mat=np.column_stack([np.ones(ok.sum()),*cs])
                av=av-mat@np.linalg.lstsq(mat,av,rcond=None)[0];bv=bv-mat@np.linalg.lstsq(mat,bv,rcond=None)[0]
            PARTIAL.append(dict(site=name,market=mk,market_op=mo,network=nk,network_op=no,
                controls=keys,n=int(ok.sum()),r_time_control_same_sample=same_sample_baseline,r_partial=corr(av,bv)))

# Fixed diagnostic lags, not the primary ranking. Positive = flow AFTER harmonic.
LAGS=[]
for name,_,_,_ in PERIODS:
    idx,s,d,day,mx,ny,_=SETS[name]
    for op in ['Wert','Betrag']:
        a=mx[('flow:Germany',op)]
        for nk in ['h5','h7','h11']:
            if (nk,'Betrag') not in ny:continue
            b=ny[(nk,'Betrag')]
            for lag in [-60,-15,0,15,60]:
                k=lag//15
                shifted=a if k==0 else np.r_[a[k:],np.full(k,np.nan)] if k>0 else np.r_[np.full(-k,np.nan),a[:k]]
                ok=np.isfinite(shifted)&np.isfinite(b)
                LAGS.append(dict(site=name,network=nk,flow_operator=op,flow_lag_minutes=lag,n=int(ok.sum()),
                    r_clean=corr(clean(shifted[ok],s[ok],d[ok]),clean(b[ok],s[ok],d[ok]))))

for name,value in [('primaer_fluss',PRIMARY),('ortsvergleich',SITE),('partial',PARTIAL),('zeitversatz',LAGS),('kanalqualitaet',AUDIT),('fluss_pruefung',FLOW_AUDIT)]:
    (HERE/(name+'.json')).write_text(json.dumps(value,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
with gzip.open(HERE/'alle_ergebnisse.csv.gz','wt',encoding='utf-8-sig',newline='') as file:
    writer=csv.DictWriter(file,fieldnames=list(dict.fromkeys(k for r in ROWS for k in r)));writer.writeheader();writer.writerows(ROWS)
# Diverse strongest source/channel combinations in each campaign, no claim of external replication.
best={}
for name,_,_,_ in PERIODS:
    seen=set();rows=[]
    for row in sorted([r for r in ROWS if r['site']==name],key=lambda r:abs(r['r_clean']),reverse=True):
        pair=(row['market'],row['network'])
        if pair in seen:continue
        seen.add(pair);rows.append(row)
        if len(rows)==20:break
    best[name]=rows
(HERE/'staerkste_metriken.json').write_text(json.dumps(best,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
(HERE/'provenienz.json').write_text(json.dumps(dict(inputs_sha256=HASHES,labels=LABELS,units=UNITS,
    periods=PERIODS,comparisons=len(ROWS),primary_flow='Elia ODS026 Germany, sign reversed for DE->BE; Luxembourg separate',
    harmonics='Signed L1N power harmonics; primary comparison uses magnitudes. Not voltage/current harmonics.',
    window='Four complete quarter-hour intervals; fixed 1h only. No frequency slopes.',
    control='Monthly local 96-position clock profile and individual dates removed from BOTH series by alternating projections.',
    bootstrap='500 whole-date resamples; both time effects refit. No screening selection correction.',
    confounding='Mainz October versus Bonn November: location and season are confounded. No causal inference.',
    pv='Both paired outputs 06<=local hour<20 for PV-bearing metrics.',
    sources=['https://opendata.elia.be/explore/dataset/ods026/','https://opendata.elia.be/explore/dataset/ods124/']),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

# Primary matrices include constant/unavailable channels as blank cells.
keys=['h3','h5','h7','h11','h13','h17','h19'];fig,axes=plt.subplots(1,2,figsize=(11,4.7),layout='constrained',sharey=True)
for ax,(name,_,_,_) in zip(axes,PERIODS):
    mat=np.full((len(keys),2),np.nan)
    for i,key in enumerate(keys):
        for j,op in enumerate(['Wert','Betrag']):
            r=get(name,'flow:Germany',op,key,'Betrag')
            if r:mat[i,j]=r['r_clean']
    cm=plt.get_cmap('RdBu_r').copy();cm.set_bad('#eeeeee')
    im=ax.imshow(np.ma.masked_invalid(mat),cmap=cm,vmin=-.6,vmax=.6,aspect='auto')
    ax.set_yticks(range(len(keys)),['|'+k.upper()+'|' for k in keys]);ax.set_xticks([0,1],['DE→BE signiert','|DE↔BE|'])
    ax.set_title(name+(' · Oktober' if name=='Mainz' else ' · November'),loc='left')
    for (i,j),v in np.ndenumerate(mat):ax.text(j,i,fmt(v) if np.isfinite(v) else 'konstant',ha='center',va='center',fontsize=10,color='white' if abs(v)>.4 else '#222')
fig.colorbar(im,ax=axes,shrink=.8,label='Pearson-r · Tagesprofil und Tagesmittel entfernt',format=FuncFormatter(lambda x,p:fmt(x)))
fig.suptitle('Physischer DE–BE-Fluss und Leistungsharmonische · direkte Werte',x=.01,ha='left',fontsize=14)
fig.savefig(HERE/'fluss_harmonische.png',dpi=180);plt.close(fig)

# Same common harmonic amplitudes allow direct inspection of site contrast.
fig,axes=plt.subplots(2,2,figsize=(11,7),layout='constrained')
for row,(name,_,_,_) in enumerate(PERIODS):
    idx,s,d,day,mx,ny,_=SETS[name]
    for col,key in enumerate(['h5','h7']):
        a,b=mx[('flow:Germany','Betrag')],ny[(key,'Betrag')];ok=np.isfinite(a)&np.isfinite(b)
        a,b=clean(a[ok],s[ok],d[ok]),clean(b[ok],s[ok],d[ok]);ax=axes[row,col]
        ax.hexbin(a,b,gridsize=35,cmap='Blues',mincnt=1,linewidths=0)
        slope,intercept=np.polyfit(a,b,1);xx=np.array([min(a),max(a)]);ax.plot(xx,slope*xx+intercept,color='#9d593c',lw=1.5)
        ax.set_title(name+' · |'+key.upper()+'| · r = '+fmt(corr(a,b)),loc='left',fontsize=11)
        ax.set_xlabel('|Physischer Fluss DE–BE| · Zeitkontrollen entfernt (MW)',fontsize=8)
        ax.set_ylabel('Harmonikbetrag · Zeitkontrollen entfernt (%)',fontsize=8)
        ax.xaxis.set_major_formatter(FuncFormatter(lambda x,p:fmt(x)));ax.yaxis.set_major_formatter(FuncFormatter(lambda x,p:fmt(x)))
        ax.spines[['top','right']].set_visible(False)
fig.suptitle('Gleiche Harmonikkanäle in Mainz und Bonn',x=.01,ha='left',fontsize=14)
fig.savefig(HERE/'fluss_h5_h7.png',dpi=180);plt.close(fig)
print(json.dumps(dict(comparisons=len(ROWS),flow=FLOW_AUDIT,
    primary=[{k:r[k] for k in ['site','market_op','network','r_raw','r_clock','r_clean','r_halves']} for r in PRIMARY]),ensure_ascii=True),flush=True)
