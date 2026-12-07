"""Independent least-squares validation of selected network-network results."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json,hashlib
import numpy as np

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
DATA=ROOT/'editor/web/public/lokal'
meta=json.loads((HERE/'provenienz.json').read_text(encoding='utf-8'))
for key,digest in meta['inputs_sha256'].items():
    assert hashlib.sha256((DATA/(key+'.json')).read_bytes()).hexdigest()==digest,key
rows=json.loads((HERE/'ergebnisse.json').read_text(encoding='utf-8'))
for r in rows:
    assert r['left']!=r['right']
    assert not (r['left'].startswith('Frequenz') and r['right'].startswith('Frequenz'))
    assert r['n']>=200
    assert -1<=r['r_clean']<=1
    assert r['left'] not in ['h0','h1','h2','h4','h9']
    assert r['right'] not in ['h0','h1','h2','h4','h9']
checks=[]
for period,start,end in meta['periods']:
    selected=next(r for r in rows if r['period']==period and r['left']=='thd' and r['left_operator']=='Wert' and r['right']=='h5' and r['right_operator']=='Betrag')
    lo,hi=[int(datetime.fromisoformat(t).timestamp()) for t in (start,end)]
    docs={key:json.loads((DATA/(key+'.json')).read_text(encoding='utf-8'))['data'] for key in ['thd','h5','h1']}
    points=[]
    for stamp,a in docs['thd'].items():
        t=datetime.fromisoformat(stamp)
        if not lo<=t.timestamp()<hi or stamp not in docs['h5']:continue
        local=t.astimezone(ZoneInfo('Europe/Berlin'))
        points.append((local.date().isoformat(),local.hour*4+local.minute//15,a,abs(docs['h5'][stamp])))
    dates=sorted(set(p[0] for p in points));slots=sorted(set(p[1] for p in points))
    di={d:i for i,d in enumerate(dates)};si={s:i for i,s in enumerate(slots)}
    design=np.zeros((len(points),len(dates)+len(slots)))
    for i,(date,slot,a,b) in enumerate(points):design[i,di[date]]=1;design[i,len(dates)+si[slot]]=1
    y=np.array([[p[2],p[3]] for p in points])
    coefficients=np.linalg.lstsq(design,y,rcond=None)[0]
    residual=y-design@coefficients
    r=float(np.corrcoef(residual.T)[0,1])
    assert abs(r-selected['r_clean'])<1e-10,(period,r,selected['r_clean'])
    checks.append(dict(period=period,n=len(points),r_independent_least_squares=r,r_saved=selected['r_clean']))
out=dict(input_hashes_unchanged=True,rows=len(rows),same_channel_pairs_excluded=True,
    frequency_slope_pairs_excluded=True,independent_least_squares=checks)
(HERE/'pruefung.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(out,ensure_ascii=True))
