"""H11 versus each reported generation type: BE/NL/FR, fixed comparable recipes."""
import os
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json,gzip,hashlib,csv
import numpy as np
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1]
snapfile=ROOT/'analysis/breite_suche/harmonische/marktdaten.json.gz'
S=json.loads(gzip.decompress(snapfile.read_bytes()))
epoch=lambda s:int(datetime.fromisoformat(s).timestamp())
idx=np.arange(epoch('2026-11-08T23:00Z'),epoch('2026-11-15T23:00Z'),900)
def loadlocal(key):return {epoch(t):v for t,v in json.loads((ROOT/'editor/web/public/lokal'/(key+'.json')).read_text(encoding='utf-8'))['data'].items()}
def align(d):return np.array([d.get(int(t),np.nan) for t in idx],float)
h11=align(loadlocal('h11'));voltage=align(loadlocal('spannung'))
markets={k:align({int(t):v for t,v in d.items()}) for k,d in S['data'].items()}
local=[datetime.fromtimestamp(int(t),ZoneInfo('Europe/Berlin')) for t in idx]
slots=np.array([v.hour*4+v.minute//15 for v in local]);days=np.array([v.date().toordinal() for v in local]);day=(slots>=24)&(slots<80)
def op(a,name):
    if name=='Wert':return a
    if name=='Differenz':return np.r_[np.nan,np.diff(a)]
    w=np.stack([a]+[np.r_[np.full(i,np.nan),a[:-i]] for i in [1,2,3]])
    return w.mean(axis=0) if name=='Mittel 1h' else w.min(axis=0)
def corr(a,b):
    if len(a)<60 or np.std(a)<1e-12 or np.std(b)<1e-12:return None
    return float(np.corrcoef(a,b)[0,1])
def res(a,g):return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
def clean(a,s,d):
    _,di=np.unique(d,return_inverse=True);a=a.copy()
    for _ in range(60):
        old=a.copy();a=res(res(a,s),di)
        if max(abs(a-old))<1e-10:break
    return a
def bootstrap(a,b,s,d):
    dates=np.unique(d);parts=[np.where(d==v)[0] for v in dates];rng=np.random.default_rng(20261208);out=[]
    for _ in range(500):
        z=np.concatenate([parts[i] for i in rng.integers(0,len(parts),len(parts))])
        r=corr(clean(a[z],s[z],d[z]),clean(b[z],s[z],d[z]))
        if r is not None:out.append(r)
    return np.quantile(out,[.025,.975]).tolist()
ROWS=[];DATA={}
recipes=[('Wert','Wert'),('Wert','Mittel 1h'),('Mittel 1h','Mittel 1h'),('Differenz','Differenz')]
for country in ['BE','NL','FR']:
    controls={
        'country_DA':op(markets[country+':price'],'Mittel 1h'),
        'country_AEP':op(markets[country+':balancing_price_A04'],'Minimum 1h'),
        'country_load':markets[country+':load'],
        'DE_load':markets['DE_LU:load'],
        'local_voltage':op(voltage,'Mittel 1h')}
    for key in [k for k in markets if k.startswith(country+':gen:')]+[country+':price',country+':balancing_price_A04']:
        for mo,no in recipes+([('Minimum 1h','Mittel 1h')] if key.endswith('A04') else []):
            a,b=op(markets[key],mo),op(h11,no)
            ok=np.isfinite(a)&np.isfinite(b)&(day if key.endswith('B16') else True)
            if ok.sum()<200:continue
            aa,bb=a[ok],b[ok];s,d=slots[ok],days[ok]
            r=corr(clean(aa,s,d),clean(bb,s,d))
            if r is None:continue
            halves=[]
            for h in [idx<(idx[0]+idx[-1])/2,idx>=(idx[0]+idx[-1])/2]:
                z=ok&h;halves.append(corr(clean(a[z],slots[z],days[z]),clean(b[z],slots[z],days[z])) if z.sum()>=60 else None)
            row=dict(country=country,market=key,label=S['labels'][key],market_op=mo,network='h11',network_op=no,
                site='Bonn',n=int(ok.sum()),pv_06_20=key.endswith('B16'),r_raw=corr(aa,bb),
                r_clock=corr(res(aa,s),res(bb,s)),r_clean=r,r_halves=halves)
            if ':gen:' in key and (mo,no)==('Mittel 1h','Mittel 1h'):
                z=ok&np.isfinite(np.stack(list(controls.values()))).all(axis=0)
                if z.sum()>=200:
                    av,bv=clean(a[z],slots[z],days[z]),clean(b[z],slots[z],days[z]);base=corr(av,bv)
                    c=[clean(v[z],slots[z],days[z]) for v in controls.values()];c=[(v-v.mean())/v.std() for v in c if v.std()>1e-12]
                    mat=np.column_stack([np.ones(z.sum()),*c])
                    av-=mat@np.linalg.lstsq(mat,av,rcond=None)[0];bv-=mat@np.linalg.lstsq(mat,bv,rcond=None)[0]
                    row.update(n_partial=int(z.sum()),r_same_sample_before_price_load_voltage=base,
                        r_partial_prices_load_voltage=corr(av,bv),partial_controls=list(controls))
            ROWS.append(row);DATA[(key,mo,no)]=(a,b,ok)
    print(country,'H11 generation checks complete',flush=True)
with gzip.open(HERE/'h11_alle_erzeugungsarten.csv.gz','wt',encoding='utf-8-sig',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in ROWS for k in r)));w.writeheader();w.writerows(ROWS)
(HERE/'h11_ergebnisse.json').write_text(json.dumps(ROWS,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
SELECTED=[]
for country in ['BE','NL','FR']:
    candidates=[r for r in ROWS if r['country']==country and ':gen:' in r['market'] and (r['market_op'],r['network_op'])==('Mittel 1h','Mittel 1h')]
    candidates.sort(key=lambda r:abs(r['r_clean']),reverse=True)
    stable=[r for r in candidates if all(v is not None and v*r['r_clean']>0 for v in r['r_halves'])]
    chosen=candidates[:1]
    if stable and stable[0] not in chosen:chosen.append(stable[0])
    # Explicit Belgian waste and wind checks answer the concrete generation question.
    if country=='BE':
        chosen+= [r for r in candidates if r['market'] in ['BE:gen:B17','BE:gen:B19'] and r not in chosen]
    for row in chosen:
        a,b,ok=DATA[(row['market'],row['market_op'],row['network_op'])];s,d=slots[ok],days[ok]
        row['day_bootstrap_95pct']=bootstrap(a[ok],b[ok],s,d)
        _,sc=np.unique(s,return_inverse=True);_,dc=np.unique(d,return_inverse=True)
        mat=np.column_stack([np.ones(ok.sum()),np.eye(sc.max()+1)[sc][:,1:],np.eye(dc.max()+1)[dc][:,1:]])
        v=np.column_stack([a[ok],b[ok]]);e=v-mat@np.linalg.lstsq(mat,v,rcond=None)[0]
        assert abs(corr(e[:,0],e[:,1])-row['r_clean'])<1e-9
        row['independent_ols_agrees']=True;SELECTED.append(row)
(HERE/'h11_gepruefte_erzeugung.json').write_text(json.dumps(SELECTED,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
hashes={str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in [snapfile,ROOT/'editor/web/public/lokal/h11.json',ROOT/'editor/web/public/lokal/spannung.json']}
(HERE/'h11_provenienz.json').write_text(json.dumps(dict(inputs_sha256=hashes,comparisons=len(ROWS),
    site='Bonn only: H11 is constant zero in Mainz; no geographic H11 comparison possible.',
    controls='Quarter-hour local daily profile and individual dates removed from BOTH signals. Conditional correlations also remove country DA/AEP, country/DE load, local voltage, without a causal claim.',
    windows='Exactly one fixed 1h window, four complete quarters. PV both outputs 06-20 local.',
    bootstrap='500 whole-date resamples, clock/date effects refit. Selection not corrected; Bonn only 7 days.'),indent=2)+'\n',encoding='utf-8')
print(json.dumps(SELECTED,ensure_ascii=True),flush=True)
