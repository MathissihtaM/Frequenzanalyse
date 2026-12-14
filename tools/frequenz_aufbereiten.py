"""Rebuild displayed frequency from raw seconds/Fluke records; preserve 15-min analysis data."""
from projektpfade import ROOT as PROJECT_ROOT
from pathlib import Path
from datetime import datetime,timezone,timedelta
from collections import defaultdict
import json,gzip,subprocess,io,math,shutil
import argparse
from zoneinfo import ZoneInfo

ROOT=PROJECT_ROOT
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--minutes',type=int,choices=[1,3],default=1)
MINUTES=parser.parse_args().minutes
SECONDS=MINUTES*60
FILE=ROOT/'editor/web/public/lokal/freq.json'
doc=json.loads(FILE.read_text(encoding='utf-8'))
old=doc.get('data15Minute',doc['data'])
slopes=dict(doc['slope15PerMinute'])
output={};counts={};report=[]
def iso(t):return datetime.fromtimestamp(t,timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
def publish(groups,minimum):
    values={iso(t):s/n for t,(s,n) in groups.items() if n>=minimum}
    output.update(values);counts.update({iso(t):n for t,(s,n) in groups.items() if n>=minimum})
    return len(values)

# Only official cached monthly requests, excluding diagnostic probes and market responses.
import hashlib
from vergleichsmonate import MONTHS,bounds
import urllib.parse
for year,month in MONTHS:
    lo,hi=bounds(year,month);groups=defaultdict(lambda:[0.,0])
    for start in range(lo,hi,3*86400):
        end=min(start+3*86400,hi)
        url='https://api.energy-charts.info/frequency?'+urllib.parse.urlencode(dict(region='DE-Freiburg',start=start,end=end-1))
        cache=ROOT/'.comparison-cache'/(hashlib.sha256(url.encode()).hexdigest()+'.json.gz')
        raw=json.loads(gzip.decompress(cache.read_bytes()))
        for t,v in zip(raw['unix_seconds'],raw['data']):
            if lo<=t<hi and isinstance(v,(int,float)) and math.isfinite(v):
                g=groups[t//SECONDS*SECONDS];g[0]+=v;g[1]+=1
    n=publish(groups,math.ceil(SECONDS*.95));report.append({'period':f'{year}-{month:02}','resolutionSeconds':SECONDS,'blocks':n,'expected':(hi-lo)//SECONDS})
    print(year,month,n,flush=True)

inventory=json.loads((ROOT/'daten/arbeitsdaten/messdaten_inventar.json').read_text(encoding='utf-8'))
# Use the same Fluke channels as the existing GUI, not the separate October-only logger.
for meta in inventory[1:]:
    step=int(next(iter(meta['intervals_ms'])));dt=datetime.strptime(meta['first'],'%d.%m.%Y %H:%M:%S.%f')
    # Preserve the original timestamp convention, including interval-end timestamp in raw export.
    offset=2 if dt.month==10 else 1
    origin=round(dt.replace(tzinfo=timezone(timedelta(hours=offset))).timestamp()*1000)-step
    groups=defaultdict(lambda:[0.,0])
    proc=subprocess.Popen(['tar','-xOf',str(ROOT/meta['archive'])],stdout=subprocess.PIPE)
    with io.TextIOWrapper(proc.stdout,encoding='utf-16-le',newline='') as stream:
        header=stream.readline().rstrip('\r\n').split('\t');col=header.index('Frequenz Avg')
        for i,line in enumerate(stream):
            value=float(line.split('\t',col+1)[col].replace(',','.'))
            if math.isfinite(value):
                t=(origin+i*step)//(SECONDS*1000)*SECONDS;g=groups[t];g[0]+=value;g[1]+=1
    if proc.wait()!=0:raise RuntimeError('Archive stream failed')
    n=publish(groups,math.ceil(SECONDS*1000/step*.95));report.append({'archive':meta['archive'],'resolutionSeconds':SECONDS,'blocks':n,'inputStepMs':step})
    print(meta['first'],n,flush=True)

assert output and doc['slope15PerMinute']==slopes
# Full historical quarter-hour means reconstructed from the finer means must agree.
for t,v in old.items():
    stamp=int(datetime.fromisoformat(t).timestamp())
    keys=[iso(stamp+i*SECONDS) for i in range(900//SECONDS)]
    if all(k in output and counts[k]==SECONDS for k in keys):
        reconstructed=sum(output[k] for k in keys)/len(keys)
        assert abs(reconstructed-v)<1e-9,(t,reconstructed,v)
doc['data15Minute']=old
doc['data']=dict(sorted(output.items()))
doc['displayResolutionSeconds']=SECONDS
doc['aggregationNote']=f'{MINUTES}-minute means from original samples; 15-minute OLS slopes preserved separately. Minimum sample coverage 95%.'
FILE.write_text(json.dumps(doc,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf-8')
shutil.copyfile(FILE,ROOT/'editor/web/out/lokal/freq.json')
(ROOT/'daten/berichte'/f'frequency-{MINUTES}min-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(f'{MINUTES}-minute values:',len(output),'15-minute baseline:',len(old),'unchanged slopes:',len(slopes),flush=True)

# Keep the separately requested September drift window after a full rebuild.
from driftzeitraum_aufbereiten import import_frequency
print('September drift window:', import_frequency(minutes=MINUTES)['displayBlocks'], flush=True)
