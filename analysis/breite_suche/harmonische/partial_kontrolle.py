"""Focused fixed-control partial correlation for Bonn BE-price versus H11."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json,gzip
import numpy as np

HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[2]
snapshot=json.loads(gzip.decompress((HERE/'marktdaten.json.gz').read_bytes()))
market={k:{int(t):float(v) for t,v in values.items()} for k,values in snapshot['data'].items()}
def load(key):
    d=json.loads((ROOT/'editor/web/public/lokal'/(key+'.json')).read_text())
    return {int(datetime.fromisoformat(t).timestamp()):float(v) for t,v in d['data'].items()}
epoch=lambda t:int(datetime.fromisoformat(t).timestamp())
idx=np.arange(epoch('2026-11-08T23:00Z'),epoch('2026-11-15T23:00Z'),900)
def align(d):return np.array([d.get(int(t),np.nan) for t in idx])
def window(a,fn):return fn(np.stack([a]+[np.r_[np.full(i,np.nan),a[:-i]] for i in [1,2,3]]),axis=0)
price=window(align(market['BE:balancing_price_A04']),np.min)
h11=window(align(load('h11')),np.mean)
de_load=align(market['DE_LU:load'])
voltage=align(load('spannung'))
controls={'DE Last aktuell':de_load,'DE Last Mittel 1 h':window(de_load,np.mean),
    'Spannung Mittel 1 h':window(voltage,np.mean)}
# Every case uses exactly the same observations, including the no-control baseline.
valid=np.isfinite(np.stack([price,h11]+list(controls.values()))).all(axis=0)
dates=[datetime.fromtimestamp(int(t),ZoneInfo('Europe/Berlin')) for t in idx[valid]]
slots=np.array([v.hour*4+v.minute//15 for v in dates])
_,days=np.unique([v.date().toordinal() for v in dates],return_inverse=True)
def res(a,g):return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
def two(a):
    x=a[valid].copy()
    for _ in range(40):
        prev=x;x=res(res(x,slots),days)
        if np.max(np.abs(x-prev))<1e-10:break
    return x
def corr(a,b):return float(np.corrcoef(a,b)[0,1])
def regress(a,keys):
    if not keys:return a
    z=np.column_stack([np.ones(len(a))]+[(clean_controls[k]-clean_controls[k].mean())/clean_controls[k].std() for k in keys])
    e=a-z@np.linalg.lstsq(z,a,rcond=None)[0]
    assert np.max(np.abs(z.T@e))<1e-7
    return e
a,b=two(price),two(h11)
clean_controls={k:two(v) for k,v in controls.items()}
cases=[[],['DE Last aktuell'],['DE Last Mittel 1 h'],
    ['DE Last aktuell','DE Last Mittel 1 h'],['Spannung Mittel 1 h'],
    ['DE Last Mittel 1 h','Spannung Mittel 1 h'],
    ['DE Last aktuell','DE Last Mittel 1 h','Spannung Mittel 1 h']]
rows=[dict(controls=keys,r_partial=corr(regress(a,keys),regress(b,keys))) for keys in cases]
baseline=next(r for r in json.loads((HERE/'kontrollen.json').read_text(encoding='utf-8'))['checked']
    if r['period']=='Bonn' and r['pair']==['BE:balancing_price_A04','Minimum 1h','h11','Mittel 1h'])
assert len(a)==baseline['n'] and abs(rows[0]['r_partial']-baseline['r_within_day'])<1e-10
result=dict(period='Bonn, 9.–15. November 2026',n=len(a),
    target='BE Ausgleichsenergiepreis (Minimum 1 h) versus Leistungsharmonische H11 (Mittel 1 h)',
    method='First remove local-time quarter-hour profile and individual date means from price, H11, and every control on identical observations. Then regress both targets on the same standardized linear controls and intercept and correlate residuals.',
    parameter_search=False,rows=rows,
    h11_control_correlations={k:corr(b,v) for k,v in clean_controls.items()},
    caution='Descriptive partial correlations after exploratory selection, no causal or exogeneity claim. German aggregate load and local voltage are proxies, not all local load/equipment factors.')
(HERE/'partial-kontrolle.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
fmt=lambda v:format(v,'.5g').replace('.',',')
mean=next(r['r_partial'] for r in rows if r['controls']==['DE Last Mittel 1 h'])
joint=rows[-1]['r_partial']
paragraph='## Zusätzliche Last- und Spannungskontrolle\n\n'
paragraph+=f'Der Bonner BE-Preis/H11-Befund bleibt bei identischen {len(a)} Zeitpunkten nach zusätzlicher linearer Kontrolle der deutschen Last (festes Stundenmittel) mit partiellem r = {fmt(mean)} bestehen; '
paragraph+=f'bei gemeinsamer Kontrolle von aktueller deutscher Last, deren Stundenmittel und örtlichem Spannungs-Stundenmittel beträgt r = {fmt(joint)}. '
paragraph+='Alle Größen wurden vorher um Tagesprofil und individuelle Tagesmittel bereinigt. Der Zusammenhang lässt sich damit nicht vollständig durch eine einfache lineare Beziehung zu diesen Last- und Spannungsproxys erklären. Örtliche Lasten und Geräte sowie andere gemeinsame Einflussgrößen bleiben mögliche Erklärungen; ein Kausalnachweis folgt daraus nicht. Einzelwerte stehen in `partial-kontrolle.json`.\n'
path=HERE/'KONTROLLEN.md';text=path.read_text(encoding='utf-8')
if '## Zusätzliche Last- und Spannungskontrolle' in text:text=text.split('## Zusätzliche Last- und Spannungskontrolle')[0].rstrip()+'\n'
path.write_text(text+'\n'+paragraph,encoding='utf-8')
print(json.dumps(result,ensure_ascii=True))
