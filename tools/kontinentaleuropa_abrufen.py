"""Read-only ENTSO-E retrieval for the CE reporting footprint; no token is persisted.

Run with the project's Python environment. Cached original XML is local/ignored.
Published normalized inputs contain provenance and remain usable without an API key.
"""
from __future__ import annotations
from projektpfade import ROOT as PROJECT_ROOT
import argparse, ast, concurrent.futures, gzip, hashlib, io, json, math, os, re
import subprocess, threading, time, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT=PROJECT_ROOT
CACHE=ROOT/'.comparison-cache/continental'; CACHE.mkdir(parents=True,exist_ok=True)
LOCAL=ROOT/'editor/web/public/lokal'
TZ=ZoneInfo('Europe/Berlin')
# Non-overlapping bidding areas: Germany/Luxembourg once; Italy without Sardinia.
ZONES='AL AT BA BE BG CH CZ DE_LU DK_1 EE ES FR GR HR HU IT_CALA IT_CNOR IT_CSUD IT_NORD IT_SICI IT_SUD LT LV MD ME MK NL PL PT RO RS SI SK XK'.split()
SCOPE_EXCLUSIONS={'TR':'Türkei','UA':'Ukraine','MA':'Marokko','DZ':'Algerien','TN':'Tunesien'}
MONTHS=[(2025,7),(2025,10),(2026,7),(2026,10),(2026,11)]
GERMAN_CONTROLS=['DE_50HZ','DE_AMPRION','DE_TENNET','DE_TRANSNET']
PSRS=[f'B{i:02}' for i in range(1,21)]
TOKEN=''
LOCK=threading.Lock()
def iso(t): return datetime.fromtimestamp(t,timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
def epoch(s): return int(datetime.fromisoformat(s.replace('Z','+00:00')).timestamp())
def dump(path,doc): path.write_text(json.dumps(doc,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf-8')
def bounds(y,m):return int(datetime(y,m,1,tzinfo=TZ).timestamp()),int(datetime(y+(m==12),m%12+1,1,tzinfo=TZ).timestamp())
def token():
    value=os.environ.get('ENTSOE_API_TOKEN','').strip()
    if value:return value
    cmd=Path.home()/'AppData/Local/Google/Cloud SDK/google-cloud-sdk/bin/gcloud.cmd'
    result=subprocess.run([str(cmd),'secrets','versions','access','latest','--secret=ENTSOE_API_TOKEN','--project=entsomonitor'],capture_output=True,text=True,timeout=60)
    if result.returncode or not result.stdout.strip():raise RuntimeError('ENTSO-E token unavailable; no credentials have been logged.')
    return result.stdout.strip()
def mappings():
    path=CACHE/'area-eic.json'
    if path.exists():return json.loads(path.read_text())
    # Parse literal enum values, never execute downloaded source.
    with urllib.request.urlopen('https://raw.githubusercontent.com/EnergieID/entsoe-py/master/entsoe/mappings.py',timeout=40) as r:source=r.read().decode()
    node=next(n for n in ast.parse(source).body if isinstance(n,ast.ClassDef) and n.name=='Area')
    result={}
    for n in node.body:
        if isinstance(n,ast.Assign):
            try:v=ast.literal_eval(n.value)
            except (ValueError,TypeError):continue
            if isinstance(v,tuple) and v and isinstance(v[0],str):result[n.targets[0].id]=v[0]
    dump(path,result);return result
def xml_documents(raw):
    if raw[:2]==b'PK':
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:return [archive.read(n) for n in archive.namelist() if n.endswith('.xml')]
    return [raw]
def parse(raw,kind,lo,hi):
    output={};errors=[];resolutions=set();currencies=set();seen=set();priorities={};overlap_count=0
    for doc in xml_documents(raw):
        root=ET.fromstring(doc)
        for n in root.iter():n.tag=n.tag.split('}')[-1]
        if root.tag=='Acknowledgement_MarketDocument':
            errors.extend(n.text or '' for n in root.findall('.//Reason/text'));continue
        created=root.findtext('createdDateTime','1970-01-01T00:00:00Z')
        revision=int(root.findtext('revisionNumber','1'))
        for ts in root.findall('TimeSeries'):
            if kind=='price' and ts.findtext('classificationSequence_AttributeInstanceComponent.position','1') != '1':continue
            if kind=='price' and ts.findtext('contract_MarketAgreement.type','A01') != 'A01':continue
            if kind=='imbalance' and ts.findtext('businessType') != 'A19':continue
            if kind=='balancing_price' and ts.findtext('businessType') != 'A19':continue
            psr=ts.findtext('MktPSRType/psrType')
            # Consumption is a separate series in A75, not positive generation.
            if kind=='generation' and ts.find('outBiddingZone_Domain.mRID') is not None:continue
            direction=ts.findtext('flowDirection.direction')
            key=psr if kind=='generation' else (('imbalance_'+str(direction)) if kind=='imbalance' else ('balancing_price_'+str(direction) if kind=='balancing_price' else kind))
            if not key:continue
            unit=ts.findtext('quantity_Measure_Unit.name')
            if kind in ('generation','load') and unit not in (None,'MAW'):continue
            currency=ts.findtext('currency_Unit.name')
            if currency:currencies.add(currency)
            for period in ts.findall('Period'):
                start=epoch(period.findtext('timeInterval/start'));end=epoch(period.findtext('timeInterval/end'))
                resolution=period.findtext('resolution');match=re.fullmatch(r'PT(?:(\d+)H)?(?:(\d+)M)?',resolution or '')
                if not match:raise ValueError('Unsupported ENTSO-E resolution: '+str(resolution))
                step=int(match[1] or 0)*3600+int(match[2] or 0)*60
                if step not in (900,1800,3600):raise ValueError('Unexpected native time step '+str(step))
                resolutions.add(step)
                points=[]
                for p in period.findall('Point'):
                    value=p.findtext('quantity') or p.findtext('price.amount') or p.findtext('imbalance_Price.amount')
                    if value is not None:points.append((int(p.findtext('position'))-1,float(value),p.findtext('imbalance_Price.category')))
                points.sort()
                curve=ts.findtext('curveType','A01')
                for i,(position,value,category) in enumerate(points):
                    point_key=('balancing_price_'+str(category)) if kind=='balancing_price' else key
                    a=start+position*step
                    b=(start+points[i+1][0]*step if i+1<len(points) else end) if curve=='A03' else a+step
                    if not math.isfinite(value):continue
                    if kind=='imbalance' and unit=='MWH':value=value*3600/step
                    for t in range(max(a,lo),min(b,hi),900):
                        marker=(point_key,t)
                        # Overlapping documents must agree, never sum revisions twice.
                        priority=(created,revision,start)
                        if marker in seen and abs(output[point_key][iso(t)]-value)>1e-5:
                            if priority==priorities[marker]:raise ValueError(f'Conflicting overlapping series for {point_key} at {iso(t)}')
                            overlap_count+=1
                        if marker not in seen or priority>=priorities[marker]:
                            output.setdefault(point_key,{})[iso(t)]=value;seen.add(marker);priorities[marker]=priority
    return dict(data=output,notes=errors,nativeResolutionSeconds=sorted(resolutions),currencies=sorted(currencies),resolvedOverlapCount=overlap_count,overlapPolicy='Newest document timestamp/revision, then latest period start. Equal-priority conflicting values are rejected.')
def fetch_job(job):
    zone,y,m,kind=job;lo,hi=bounds(y,m)
    path=CACHE/f'{zone}-{y}-{m:02}-{kind}.json.gz'
    if path.exists():
        cached=json.loads(gzip.decompress(path.read_bytes()))
        if cached.get('parserVersion')==3:return zone,y,m,kind,cached
    params=dict(documentType={'generation':'A75','load':'A65','price':'A44','imbalance':'A86','balancing_price':'A85'}[kind],periodStart=datetime.fromtimestamp(lo,timezone.utc).strftime('%Y%m%d%H%M'),periodEnd=datetime.fromtimestamp(hi,timezone.utc).strftime('%Y%m%d%H%M'))
    area=AREAS[zone]
    if kind=='generation':params.update(processType='A16',in_Domain=area)
    elif kind=='load':params.update(processType='A16',outBiddingZone_Domain=area)
    elif kind=='price':params.update(in_Domain=area,out_Domain=area)
    else:params.update(controlArea_Domain=AREAS['DE'] if zone=='DE_LU' else area)
    rawpath=CACHE/f'{zone}-{y}-{m:02}-{kind}.xml.gz'
    if rawpath.exists():raw=gzip.decompress(rawpath.read_bytes())
    else:
        for attempt in range(3):
            try:
                url='https://web-api.tp.entsoe.eu/api?'+urllib.parse.urlencode(dict(params,securityToken=TOKEN))
                with urllib.request.urlopen(url,timeout=100) as response:raw=response.read()
                break
            except urllib.error.HTTPError as error:
                if error.code==400:
                    raw=error.read();break
                if attempt==2:raise RuntimeError(f'{zone} {y}-{m:02} {kind}: HTTP {error.code}') from None
                time.sleep(3*(attempt+1))
            except (TimeoutError,urllib.error.URLError):
                if attempt==2:raise RuntimeError(f'{zone} {y}-{m:02} {kind}: network timeout/failure') from None
                time.sleep(3*(attempt+1))
        rawpath.write_bytes(gzip.compress(raw))
    try:result=parse(raw,kind,lo,hi)
    except Exception as error:result=dict(data={},notes=[str(error)],nativeResolutionSeconds=[],currencies=[])
    result.update(query=params,provider='ENTSO-E Transparency Platform',parserVersion=3)
    path.write_bytes(gzip.compress(json.dumps(result).encode()))
    with LOCK: print(zone,y,m,kind,sum(len(v) for v in result['data'].values()),'; '.join(result['notes'])[:140],flush=True)
    return zone,y,m,kind,result
def download(workers=4,limit=None,kinds=('generation','load','price')):
    global TOKEN,AREAS
    AREAS=mappings()
    # DE_LU is the bidding zone; A75/A65 query it consistently, no LU double count.
    for z in ZONES:
        if z not in AREAS:raise ValueError('No verified EIC mapping for '+z)
    TOKEN=token()
    jobs=[(z,y,m,k) for y,m in MONTHS for z in ZONES for k in kinds]
    if 'imbalance' in kinds:
        jobs=[j for j in jobs if not (j[0]=='DE_LU' and j[3]=='imbalance')]
        jobs.extend((z,y,m,'imbalance') for y,m in MONTHS for z in GERMAN_CONTROLS)
    if limit:jobs=jobs[:limit]
    failures=[]
    with concurrent.futures.ThreadPoolExecutor(workers) as pool:
        futures={pool.submit(fetch_job,j):j for j in jobs}
        for f in concurrent.futures.as_completed(futures):
            try:f.result()
            except Exception as e:
                failures.append(dict(job=futures[f],error=str(e)));print('FAILED',futures[f],str(e),flush=True)
    dump(CACHE/'download-failures.json',failures)
    print('Download finished',len(jobs),'jobs;',len(failures),'failures',flush=True)
def reparse(errors_only=False):
    failures=[];count=0
    for path in CACHE.glob('*.xml.gz'):
        match=re.fullmatch(r'(.+)-(\d{4})-(\d{2})-(generation|load|price|imbalance|balancing_price)\.xml.gz',path.name)
        if not match:continue
        zone,y,m,kind=match.groups();lo,hi=bounds(int(y),int(m));target=path.with_name(path.name.replace('.xml.gz','.json.gz'))
        if zone not in ZONES and zone not in GERMAN_CONTROLS:continue
        previous=json.loads(gzip.decompress(target.read_bytes())) if target.exists() else {}
        if errors_only and not any('Conflicting' in n or 'Unsupported' in n or 'Unexpected' in n for n in previous.get('notes',[])):continue
        try:result=parse(gzip.decompress(path.read_bytes()),kind,lo,hi)
        except Exception as error:
            result=dict(data={},notes=[str(error)],nativeResolutionSeconds=[],currencies=[]);failures.append(dict(file=path.name,error=str(error)))
        result.update(query=previous.get('query',{}),provider='ENTSO-E Transparency Platform',parserVersion=3)
        target.write_bytes(gzip.compress(json.dumps(result).encode()));count+=1
    dump(CACHE/'parse-failures.json',failures)
    print('Parsed',count,'cached responses;',len(failures),'conflicts/errors',flush=True)
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--workers',type=int,default=8);parser.add_argument('--limit',type=int)
    parser.add_argument('--balancing',action='store_true')
    parser.add_argument('--reparse',action='store_true')
    parser.add_argument('--errors-only',action='store_true')
    args=parser.parse_args()
    if args.reparse:reparse(args.errors_only)
    else:download(args.workers,args.limit,('imbalance','balancing_price') if args.balancing else ('generation','load','price'))
