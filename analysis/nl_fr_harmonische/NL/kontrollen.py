"""Independent reconstruction, common-channel week controls and selected day CIs."""
import os
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json,gzip,csv,hashlib
import numpy as np
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[2]
epoch=lambda s:int(datetime.fromisoformat(s).timestamp())
PROV=json.loads((HERE/'provenienz.json').read_text(encoding='utf-8'))
for path,digest in PROV['inputs_sha256'].items():assert hashlib.sha256((ROOT/path).read_bytes()).hexdigest()==digest,path
with gzip.open(HERE/'alle_ergebnisse.csv.gz','rt',encoding='utf-8-sig') as file:rows=list(csv.DictReader(file))
snap=json.loads(gzip.decompress((ROOT/'analysis/breite_suche/harmonische/marktdaten.json.gz').read_bytes()))
def getrow(site,mk,mo,nk,no):return next(r for r in rows if (r['site'],r['market'],r['market_op'],r['network'],r['network_op'])==(site,mk,mo,nk,no))
def corr(a,b):
    if len(a)<3 or np.std(a)<1e-14 or np.std(b)<1e-14:return None
    return float(np.corrcoef(a,b)[0,1])
def res(a,g):return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
def clean(a,s,d):
    _,di=np.unique(d,return_inverse=True);a=a.copy()
    for _ in range(60):
        prev=a.copy();a=res(res(a,s),di)
        if max(abs(a-prev))<1e-10:break
    return a
def op(a,name):
    if name=='Wert':return a
    if name=='Betrag':return abs(a)
    w=np.stack([a]+[np.r_[np.full(i,np.nan),a[:-i]] for i in [1,2,3]])
    if name=='Mittel 1h':return w.mean(axis=0)
    if name=='Minimum 1h':return w.min(axis=0)
    raise ValueError(name)
def boot(a,b,s,d):
    dates=np.unique(d);ix=[np.where(d==v)[0] for v in dates];rng=np.random.default_rng(20261208);out=[]
    for _ in range(500):
        chosen=np.concatenate([ix[j] for j in rng.integers(0,len(dates),len(dates))])
        r=corr(clean(a[chosen],s[chosen],d[chosen]),clean(b[chosen],s[chosen],d[chosen]))
        if r is not None:out.append(r)
    return np.quantile(out,[.025,.975]).tolist()
CHECKS=[];WEEKS=[];DAILY=[];OLS=[]
focus=[('NL:gen:B04','Wert','h5','Betrag'),
       ('NL:Gas+Kohle+Biomasse/Last','Mittel 1h','h5','Betrag'),
       ('NL:PV/Last','Wert','h7','Betrag'),
       ('NL:price','Mittel 1h','h11','Mittel 1h')]
for site,filekey,start,end in PROV['periods']:
    ts=np.arange(epoch(start),epoch(end),900)
    local=[datetime.fromtimestamp(int(t),ZoneInfo('Europe/Berlin')) for t in ts]
    s=np.array([t.hour*4+t.minute//15 for t in local]);d=np.array([t.date().toordinal() for t in local]);day=(s>=24)&(s<80)
    def align(data):return np.array([data.get(int(t),np.nan) for t in ts])
    h={}
    for key in ['h5','h7','h11']:
        doc=json.loads((ROOT/'editor/web/public/lokal'/(key+'.json')).read_text(encoding='utf-8'))
        h[key]=align({epoch(t):v for t,v in doc['data'].items()})
    f=json.loads(gzip.decompress((HERE/(filekey+'_grenzen.json.gz')).read_bytes()))
    flow=align({epoch(r['datetime']):-r['physicalflowatborder'] for r in f if r['controlarea']=='Germany' and r['physicalflowatborder'] is not None})
    for key in ['h5','h7','h11']:
        if len(np.unique(h[key]))<10:continue
        for flow_op in ['Wert','Betrag']:
            a,b=op(flow,flow_op),abs(h[key]);ok=np.isfinite(a)&np.isfinite(b)
            # Daily means separately expose between-date associations (very few dates).
            unique=np.unique(d[ok]);am=np.array([np.mean(a[ok&(d==v)]) for v in unique]);bm=np.array([np.mean(b[ok&(d==v)]) for v in unique])
            DAILY.append(dict(site=site,network=key,flow_operator=flow_op,calendar_days=len(unique),r_daily_means=corr(am,bm)))
            if site=='Mainz' and key in ['h5','h7']:
                for block in range(4):
                    z=ok&(d>=d.min()+block*7)&(d<d.min()+(block+1)*7)
                    WEEKS.append(dict(network=key,flow_operator=flow_op,block=block+1,
                        local_days=[str(datetime.fromordinal(int(v)).date()) for v in np.unique(d[z])],n=int(z.sum()),
                        r_raw=corr(a[z],b[z]),r_clean=corr(clean(a[z],s[z],d[z]),clean(b[z],s[z],d[z]))))
            if flow_op=='Wert' and key in ['h5','h7']:
                # Joint least-squares dummy regression is independent of iterative cleaning.
                _,sc=np.unique(s[ok],return_inverse=True);_,dc=np.unique(d[ok],return_inverse=True)
                mat=np.column_stack([np.ones(ok.sum()),np.eye(sc.max()+1)[sc][:,1:],np.eye(dc.max()+1)[dc][:,1:]])
                values=np.column_stack([a[ok],b[ok]])
                residuals=values-mat@np.linalg.lstsq(mat,values,rcond=None)[0]
                actual=corr(residuals[:,0],residuals[:,1]);expected=float(getrow(site,'flow:Germany','Wert',key,'Betrag')['r_clean'])
                assert abs(actual-expected)<1e-10
                OLS.append(dict(site=site,network=key,n=int(ok.sum()),r_independent_ols=actual,r_saved=expected))
    for mk,mo,nk,no in focus:
        if len(np.unique(h[nk]))<10:continue
        a=op(align({int(t):v for t,v in snap['data'][mk].items()}),mo);b=op(h[nk],no)
        pv='PV' in mk;ok=np.isfinite(a)&np.isfinite(b)&(day if pv else True)
        if ok.sum()<200:
            CHECKS.append(dict(site=site,market=mk,market_op=mo,network=nk,network_op=no,n=int(ok.sum()),status='insufficient paired observations'))
            continue
        actual=corr(clean(a[ok],s[ok],d[ok]),clean(b[ok],s[ok],d[ok]));expected=float(getrow(site,mk,mo,nk,no)['r_clean'])
        assert abs(actual-expected)<1e-10
        CHECKS.append(dict(site=site,market=mk,market_op=mo,network=nk,network_op=no,n=int(ok.sum()),
            r_clean=actual,day_bootstrap_95pct=boot(a[ok],b[ok],s[ok],d[ok])))
    print(site,'controls finished',flush=True)
(HERE/'kontrollen.json').write_text(json.dumps(dict(input_fingerprints_match=True,primary_flow_independent_ols=OLS,
    focused_market_checks=CHECKS,mainz_separate_seven_day_blocks=WEEKS,daily_mean_diagnostics=DAILY,
    note='Daily-mean correlations use only 7/30 dates. Week blocks and day bootstrap are descriptive, not location/season identification or multiplicity correction.'),ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
print('Independent controls agree; focused confidence intervals written.')
