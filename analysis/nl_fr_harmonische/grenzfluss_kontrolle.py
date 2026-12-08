"""Conditional harmonic associations with BE/NL/FR borders, never market-market."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json,gzip
import numpy as np
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1]
snap=json.loads(gzip.decompress((ROOT/'analysis/breite_suche/harmonische/marktdaten.json.gz').read_bytes()))
epoch=lambda s:int(datetime.fromisoformat(s).timestamp())
ROWS=[]
def corr(a,b):return float(np.corrcoef(a,b)[0,1])
def res(a,g):return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
for site,filekey,start,end in [('Mainz','mainz','2026-09-30T22:00Z','2026-10-30T22:00Z'),('Bonn','bonn','2026-11-08T23:00Z','2026-11-15T23:00Z')]:
    ts=np.arange(epoch(start),epoch(end),900)
    def align(data):return np.array([data.get(int(t),np.nan) for t in ts])
    def local(key):return align({epoch(t):v for t,v in json.loads((ROOT/'editor/web/public/lokal'/(key+'.json')).read_text(encoding='utf-8'))['data'].items()})
    localtime=[datetime.fromtimestamp(int(t),ZoneInfo('Europe/Berlin')) for t in ts]
    s=np.array([v.hour*4+v.minute//15 for v in localtime]);d=np.array([v.date().toordinal() for v in localtime]);_,d=np.unique(d,return_inverse=True)
    borders={}
    for country in ['BE','NL','FR']:
        path=ROOT/'analysis/belgien_harmonische' if country=='BE' else HERE/country
        data=json.loads(gzip.decompress((path/(filekey+'_grenzen.json.gz')).read_bytes()))
        borders[country]=align({epoch(z['datetime']):-z['physicalflowatborder'] for z in data if z['controlarea']=='Germany'})
    for nk in ['h5','h7','h11']:
        y=abs(local(nk))
        if np.std(y)<1e-12:continue
        for country in borders:
            a=borders[country]
            cs={'DE load':align({int(t):v for t,v in snap['data']['DE_LU:load'].items()}),
                'country load':align({int(t):v for t,v in snap['data'][country+':load'].items()}),'local voltage':local('spannung')}
            for other in borders:
                if other!=country:cs[other+' signed flow']=borders[other];cs[other+' absolute flow']=abs(borders[other])
            ok=np.isfinite(np.stack([a,y]+list(cs.values()))).all(axis=0)
            def clean(x):
                x=x[ok].copy()
                for _ in range(60):
                    prev=x.copy();x=res(res(x,s[ok]),d[ok])
                    if max(abs(x-prev))<1e-10:break
                return x
            aa,yy=clean(a),clean(y);baseline=corr(aa,yy)
            cc=[clean(v) for v in cs.values()];cc=[(v-v.mean())/v.std() for v in cc if v.std()>1e-12]
            mat=np.column_stack([np.ones(ok.sum()),*cc]);aa-=mat@np.linalg.lstsq(mat,aa,rcond=None)[0];yy-=mat@np.linalg.lstsq(mat,yy,rcond=None)[0]
            ROWS.append(dict(site=site,country=country,network=nk,n=int(ok.sum()),r_clock_day=baseline,
                r_partial_other_borders_load_voltage=corr(aa,yy),controls=list(cs)))
(HERE/'grenzfluss_mehrfachkontrolle.json').write_text(json.dumps(dict(rows=ROWS,
    note='Descriptive partial correlations on identical paired observations, after clock/date effects. Conditioning on coupled flows can remove common genuine pathways; no causal identification.'),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(ROWS,ensure_ascii=True))
