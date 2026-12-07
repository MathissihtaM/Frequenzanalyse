"""Check whether CE balance results are simply inherited from Germany.

Optional --prepare-input reconstructs the German A86 balance from the existing
local ENTSO-E cache. No network access. The normalized input is tracked so this
check can be reproduced without that cache or an API key.
"""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json,gzip,sys,hashlib
import numpy as np

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
LOCAL=ROOT/'editor/web/public/lokal'
INPUT=HERE/'de_bilanzsaldo_input.json'
CONTROLS=['DE_50HZ','DE_AMPRION','DE_TENNET','DE_TRANSNET']
PERIODS=[('Juli 2025','2025-06-30T22:00Z','2025-07-31T22:00Z'),
    ('Oktober 2025','2025-09-30T22:00Z','2025-10-31T23:00Z'),
    ('Juli 2026','2026-06-30T22:00Z','2026-07-31T22:00Z'),
    ('Oktober 2026','2026-09-30T22:00Z','2026-10-30T22:00Z'),
    ('Bonn November 2026','2026-11-08T23:00Z','2026-11-15T23:00Z')]
if '--prepare-input' in sys.argv:
    all_values={}; hashes={}
    for y,m in [(2025,7),(2025,10),(2026,7),(2026,10),(2026,11)]:
        parts=[]
        for area in CONTROLS:
            path=ROOT/'.comparison-cache/continental'/f'{area}-{y}-{m:02}-imbalance.json.gz'
            content=path.read_bytes();hashes[path.name]=hashlib.sha256(content).hexdigest()
            d=json.loads(gzip.decompress(content))['data']
            pos,neg=d.get('imbalance_A01',{}),d.get('imbalance_A02',{})
            v={t:-x for t,x in d.get('imbalance_None',{}).items()}
            v.update({t:-x for t,x in d.get('imbalance_A03',{}).items()})
            v.update({t:-x for t,x in pos.items()});v.update(neg)
            for t in pos.keys()&neg.keys():v[t]=neg[t]-pos[t]
            parts.append(v)
        for t in set(parts[0]).intersection(*(set(p) for p in parts[1:])):
            all_values[t]=sum(p[t] for p in parts)
    INPUT.write_text(json.dumps(dict(title='Deutschland · A86/A19-Bilanzsaldo',unit='MW',
        description='Defizit positiv; Summe der vier deutschen Regelzonen, gleiche Definition wie in CE-Summe. Kein Ersatz durch betrieblichen NRV.',
        source='ENTSO-E Transparency Platform, existing normalized local cache',
        input_sha256=hashes,data=dict(sorted(all_values.items()))),ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
def load(path):
    d=json.loads(path.read_text(encoding='utf-8'))
    return {int(datetime.fromisoformat(t).timestamp()):v for t,v in d['data'].items()}
ce=load(LOCAL/'ce-bilanzsaldo.json');de=load(INPUT);freq=load(LOCAL/'freq.json')
def res(a,g):
    return a-np.bincount(g,weights=a)[g]/np.bincount(g)[g]
def corr(a,b):return float(np.corrcoef(a,b)[0,1])
rows=[]
for period,start,end in PERIODS:
    lo,hi=[int(datetime.fromisoformat(t).timestamp()) for t in (start,end)]
    times=np.arange(lo,hi,900)
    minutes=np.array([[freq.get(int(t+j*60),np.nan) for j in range(15)] for t in times])
    level=(minutes.mean(axis=1)-50)*1000
    nohour=np.full_like(minutes,np.nan)
    for h in np.unique(times//3600):
        ix=np.where(times//3600==h)[0]
        if len(ix)!=4 or not np.isfinite(minutes[ix]).all():continue
        v=minutes[ix].ravel();x=np.arange(60)-29.5
        nohour[ix]=(v-v.mean()-x*(x@(v-v.mean()))/(x@x)).reshape(4,15)
    nohour=nohour.mean(axis=1)*1000
    slots=np.array([datetime.fromtimestamp(int(t),ZoneInfo('Europe/Berlin')).hour*4+datetime.fromtimestamp(int(t),ZoneInfo('Europe/Berlin')).minute//15 for t in times])
    c=np.array([ce.get(int(t),np.nan) for t in times]);d=np.array([de.get(int(t),np.nan) for t in times])
    series={'CE inklusive DE':c,'Deutschland A86':d,'CE ohne Deutschland':c-d}
    diffs={k:np.r_[np.nan,np.diff(v)] for k,v in series.items()}
    # Identical samples for all three balances for a meaningful comparison.
    valid=np.isfinite(level)&np.isfinite(nohour)&np.isfinite(np.stack(list(diffs.values()))).all(axis=0)
    for name,a in diffs.items():
        rows.append(dict(period=period,balance=name,n=int(valid.sum()),
            r_clean=corr(res(a[valid],slots[valid]),res(level[valid],slots[valid])),
            r_clean_no_hour_ramp=corr(res(a[valid],slots[valid]),res(nohour[valid],slots[valid]))))
result=dict(note='Identical samples; differences of interval means against frequency levels. Daily profiles removed separately each month. CE without DE uses exactly the German A86 component, not operational NRV.',
    input_sha256={str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in [INPUT,LOCAL/'ce-bilanzsaldo.json',LOCAL/'freq.json']},rows=rows)
(HERE/'ce_ohne_de.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(rows,ensure_ascii=True))
