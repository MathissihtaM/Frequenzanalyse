"""Import comparison months; cached API responses and explicit missing-data report."""
from projektpfade import ROOT as PROJECT_ROOT
import json, gzip, time, urllib.request, urllib.parse, hashlib, math
from urllib.error import HTTPError
from pathlib import Path
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from concurrent.futures import ThreadPoolExecutor
import numpy as np

ROOT = PROJECT_ROOT
LOCAL = ROOT/'editor/web/public/lokal'
CACHE = ROOT/'.comparison-cache'
CACHE.mkdir(exist_ok=True)
MONTHS = [(2025,7),(2025,10),(2026,7)]
REPORT = {'frequency_source':'Energy-Charts.info / Fraunhofer ISE, Freiburg; CC BY 4.0', 'months':{}}

def get(url):
    cache=CACHE/(hashlib.sha256(url.encode()).hexdigest()+'.json.gz')
    if cache.exists(): return json.loads(gzip.decompress(cache.read_bytes()))
    for attempt in range(8):
        try:
            with urllib.request.urlopen(url,timeout=120) as r: raw=r.read()
            doc=json.loads(gzip.decompress(raw) if raw.startswith(b'\x1f\x8b') else raw)
            cache.write_bytes(gzip.compress(json.dumps(doc).encode()))
            return doc
        except HTTPError as e:
            if e.code==404: return {}
            if e.code!=429: raise
            time.sleep(max(31,float(e.headers.get('Retry-After','31'))))
    raise RuntimeError('API rate limit: '+url)

def iso(t): return datetime.fromtimestamp(t,timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
def bounds(y,m):
    z=ZoneInfo('Europe/Berlin')
    return int(datetime(y,m,1,tzinfo=z).timestamp()),int(datetime(y,m+1,1,tzinfo=z).timestamp())
def merge(key, values, field='data'):
    p=LOCAL/(key+'.json'); d=json.loads(p.read_text(encoding='utf-8'))
    if key=='freq' and field=='data' and d.get('displayResolutionSeconds',900)<900: field='data15Minute'
    d.setdefault(field,{}).update(values)
    d[field]=dict(sorted(d[field].items()))
    p.write_text(json.dumps(d,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf-8')

def frequency():
    for y,m in MONTHS:
        lo,hi=bounds(y,m); groups={}; chunks=[]
        for start in range(lo,hi,3*86400):
            end=min(start+3*86400,hi)
            url='https://api.energy-charts.info/frequency?'+urllib.parse.urlencode(dict(region='DE-Freiburg',start=start,end=end-1))
            cached=(CACHE/(hashlib.sha256(url.encode()).hexdigest()+'.json.gz')).exists()
            d=get(url); ts=d.get('unix_seconds',[]); vs=d.get('data',[])
            for t,v in zip(ts,vs):
                if lo<=t<hi and isinstance(v,(int,float)) and math.isfinite(v): groups.setdefault(t//900*900,[]).append((t,v))
            chunks.append({'url':url,'samples':len(ts)})
            print('frequency',y,m,iso(start),len(ts),flush=True)
            # Public API: 2 requests/minute. Cached runs do not need a delay.
            if not cached: time.sleep(31)
        means={}; deviations={}; slopes={}; counts={}
        for block,rows in groups.items():
            rows=sorted(dict(rows).items()); x=np.array([t-block for t,v in rows])/60; v=np.array([v for t,v in rows]); k=iso(block)
            counts[k]=len(rows)
            if len(rows)<855: continue # at least 95% of the expected second samples
            means[k]=float(v.mean()); deviations[k]=float(np.max(np.abs(v-50))*1000)
            dx=x-x.mean(); slopes[k]=float(dx@(v-v.mean())/(dx@dx))
        merge('freq',means); merge('freq',slopes,'slope15PerMinute'); merge('abweichung',deviations)
        for key in ['freq','abweichung']:
            path=LOCAL/(key+'.json'); doc=json.loads(path.read_text(encoding='utf-8'))
            segments=doc.setdefault('comparisonSources',{})
            segments[f'{y}-{m:02}']={'provider':'Energy-Charts.info / Fraunhofer ISE','location':'Freiburg','inputResolutionSeconds':1,'license':'CC BY 4.0','start':iso(lo),'endExclusive':iso(hi),'minimumSamplesPerQuarterHour':855}
            path.write_text(json.dumps(doc,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf-8')
        REPORT['months'].setdefault(f'{y}-{m:02}',{}).update({'expected_blocks':(hi-lo)//900,'frequency_blocks':len(means),'frequency_sample_counts':counts,'frequency_requests':chunks})
        save_report()

PATHS={'preis':'market/prices/day_ahead','last':'load/actual_total_load','solar':'generation/actual/B16','offshore':'generation/actual/B18','onshore':'generation/actual/B19','erdgas':'generation/actual/B04','biomasse':'generation/actual/B01','pumpspeicher':'generation/actual/B10','rebap':'market/prices/rebap','rebap-over':'market/prices/rebap_over','nrv-qs':'grid/nrv_saldo_quality_assured','nrv-op':'grid/nrv_saldo_operational'}
for p in LOCAL.glob('kw-*.json'):
    d=json.loads(p.read_text()); PATHS[p.stem]='generation/per_plant/'+d.get('eic',p.stem[3:].upper())
for eic in ['11W0-0000-0196-1','11W0-0000-0197-Z','11WD7BISC5GKW3-T']: PATHS['mainz-block-'+eic]='generation/per_plant/'+eic
for code in ['B02','B05','B06','B11','B12']: PATHS['raw-'+code]='generation/actual/'+code

def market_month(pair):
    y,m=pair; lo,hi=bounds(y,m); data={}
    def fetch(item):
        key,path=item; out={}
        # UTC shards: include preceding month for the local midnight boundary.
        for mm in [m-1,m]:
            obj=f'data/{path}/{mm:02}-{y}-{path.split("/")[-1]}.json'
            url='https://firebasestorage.googleapis.com/v0/b/entsomonitor.firebasestorage.app/o/'+urllib.parse.quote(obj,safe='')+'?alt=media'
            out.update(get(url).get('data',{}))
        return key,{t:v for t,v in out.items() if iso(lo)<=t<iso(hi) and isinstance(v,(int,float)) and math.isfinite(v)}
    with ThreadPoolExecutor(4) as pool: data=dict(pool.map(fetch,PATHS.items()))
    load=data['last']
    def combine(keys,share=False):
        return {t:sum(data[k][t] for k in keys)*(100/load[t] if share else 1) for t in load if load[t]>0 and all(t in data[k] for k in keys)}
    data['kohle']=combine(['raw-B02','raw-B05'])
    fraction=27785/(10126+82+27785+2713+1533+158)
    data['biogas-modell']={t:v*fraction for t,v in data['biomasse'].items()}
    data['gas-kohle-biogas']=combine(['erdgas','kohle','biogas-modell'],True)
    data['thermisch-anteil']=combine(['erdgas','kohle','biomasse'],True)
    data['synchron-anteil']=combine(['erdgas','kohle','biomasse','raw-B06','pumpspeicher','raw-B11','raw-B12'],True)
    data['bonn-kraftwerke']=combine([k for k in PATHS if k.startswith('kw-')])
    data['mainz-kraftwerke']=combine([k for k in PATHS if k.startswith('mainz-block-')])
    for key,values in data.items():
        if (LOCAL/(key+'.json')).exists(): merge(key,values)
    REPORT['months'].setdefault(f'{y}-{m:02}',{})['market_blocks']={k:len(v) for k,v in data.items()}
    save_report(); print('market',y,m,{k:len(v) for k,v in data.items()},flush=True)

def save_report():
    p=ROOT/'daten/berichte/comparison-import-report.json'
    p.write_text(json.dumps(REPORT,ensure_ascii=False,indent=2),encoding='utf-8')

if __name__=='__main__':
    # Fetch market data while the frequency endpoint is rate limited.
    with ThreadPoolExecutor(2) as pool:
        f=pool.submit(frequency)
        for month in MONTHS: market_month(month)
        f.result()
