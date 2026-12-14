"""Validate imported coverage, preserve original measurements, publish final coverage report."""
import json, subprocess, gzip
from pathlib import Path
import numpy as np
from vergleichsmonate import ROOT, LOCAL, MONTHS, bounds, iso

def verify():
    report=json.loads((ROOT/'daten/berichte/comparison-import-report.json').read_text(encoding='utf-8'))
    docs={p.stem:json.loads(p.read_text(encoding='utf-8')) for p in LOCAL.glob('*.json')}
    for key in ['freq','abweichung']:
        # Compare with the last shipped baseline before importing the comparison months.
        original=json.loads(subprocess.check_output(['git','show',f'51a0c30:editor/web/public/lokal/{key}.json']))
        for field in ['data','slope15PerMinute']:
            actual=docs[key].get('data15Minute',docs[key].get(field,{})) if key=='freq' and field=='data' else docs[key].get(field,{})
            assert all(actual.get(t)==v for t,v in original.get(field,{}).items()),(key,field)
    for y,m in MONTHS:
        lo,hi=bounds(y,m); start,end=iso(lo),iso(hi)
        key=f'{y}-{m:02}'; meta=report['months'][key]
        meta['coverage']={name:sum(start<=t<end for t in (doc.get('data15Minute',doc['data']) if name=='freq' else doc['data'])) for name,doc in docs.items()}
        expected=(hi-lo)//900
        assert 0<meta['coverage']['freq']<=expected,(key,meta['coverage']['freq'],expected)
        present={t for t in docs['freq'].get('data15Minute',docs['freq']['data']) if start<=t<end}
        meta['missing_frequency_blocks']=[iso(t) for t in range(lo,hi,900) if iso(t) not in present]
        assert sum(start<=t<end for t in docs['freq']['slope15PerMinute'])==len(present)
        assert meta['coverage']['spannung']==0 and meta['coverage']['thd']==0
        assert all(meta['coverage'][f'h{i}']==0 for i in range(51))
        print(key,'frequency',len(present),'/',expected,'load',meta['coverage']['last'],'price',meta['coverage']['preis'],flush=True)
        for name in ['freq','abweichung']:
            docs[name].setdefault('comparisonSources',{})[key]={'provider':'Energy-Charts.info / Fraunhofer ISE','location':'Freiburg','inputResolutionSeconds':1,'license':'CC BY 4.0','start':start,'endExclusive':end,'minimumSamplesPerQuarterHour':855}
    # Independently recompute the first clock quarter in one cached frequency response.
    for path in (ROOT/'.comparison-cache').glob('*.gz'):
        raw=json.loads(gzip.decompress(path.read_bytes()))
        if 'unix_seconds' not in raw or len(raw['data'])<900: continue
        pairs={t:v for t,v in zip(raw['unix_seconds'],raw['data']) if isinstance(v,(int,float))}
        first=min(pairs); block=first//900*900
        values=sorted((t,v) for t,v in pairs.items() if block<=t<block+900)
        if len(values)<855: continue
        x=np.array([t-block for t,v in values])/60; y=np.array([v for t,v in values])
        slope=float(np.polyfit(x,y,1)[0]); actual=docs['freq']['slope15PerMinute'][iso(block)]
        assert abs(slope-actual)<1e-10,(slope,actual)
        print('OLS cross-check:',iso(block),slope,flush=True)
        break
    else: raise AssertionError('No cached frequency response found')
    for name in ['freq','abweichung']:
        (LOCAL/(name+'.json')).write_text(json.dumps(docs[name],ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf-8')
    (ROOT/'daten/berichte/comparison-import-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Original measurements preserved; coverage and slope checks passed.',flush=True)

if __name__=='__main__': verify()
