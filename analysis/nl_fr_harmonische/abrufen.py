"""Read-only A11 physical-flow retrieval. Credentials stay in memory, never logged."""
from pathlib import Path
from datetime import datetime,timezone
import json,gzip,sys,re,urllib.request,urllib.parse,urllib.error,xml.etree.ElementTree as ET,zipfile,io,time
from concurrent.futures import ThreadPoolExecutor
ROOT=Path(__file__).resolve().parents[2];HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/'tools'))
from kontinentaleuropa_abrufen import token
MAP=json.loads((ROOT/'.comparison-cache/continental/area-eic.json').read_text())
PERIODS=[('mainz','2026-09-30T22:00Z','2026-10-30T22:00Z'),('bonn','2026-11-08T23:00Z','2026-11-15T23:00Z')]
NEIGHBORS={'NL':['DE','BE','GB','DK_1','NO_2'],'FR':['DE','BE','CH','ES','IT_NORD','GB']}
epoch=lambda s:int(datetime.fromisoformat(s).timestamp())
iso=lambda t:datetime.fromtimestamp(t,timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
TOKEN=None
def parse(raw,lo,hi):
    docs=[raw]
    if raw[:2]==b'PK':
        with zipfile.ZipFile(io.BytesIO(raw)) as z:docs=[z.read(n) for n in z.namelist() if n.endswith('.xml')]
    output={};priority={};resolutions=set();areas=set();notes=[];curves=set()
    for data in docs:
        root=ET.fromstring(data)
        for node in root.iter():node.tag=node.tag.split('}')[-1]
        if root.tag=='Acknowledgement_MarketDocument':
            notes.extend((n.text or '') for n in root.findall('.//Reason/text'));continue
        rank=(root.findtext('createdDateTime',''),int(root.findtext('revisionNumber','1')))
        for ts in root.findall('TimeSeries'):
            assert ts.findtext('quantity_Measure_Unit.name') in ['MAW',None]
            areas.add((ts.findtext('out_Domain.mRID'),ts.findtext('in_Domain.mRID')))
            curve=ts.findtext('curveType','A01');curves.add(curve)
            for p in ts.findall('Period'):
                start=epoch(p.findtext('timeInterval/start'));end=epoch(p.findtext('timeInterval/end'))
                match=re.fullmatch(r'PT(?:(\d+)H)?(?:(\d+)M)?',p.findtext('resolution'))
                assert match,'unsupported resolution'
                step=int(match[1] or 0)*3600+int(match[2] or 0)*60
                assert step in [900,1800,3600];resolutions.add(step)
                points=sorted([(int(v.findtext('position'))-1,float(v.findtext('quantity'))) for v in p.findall('Point')])
                for i,(position,value) in enumerate(points):
                    a=start+position*step
                    b=min(end,start+points[i+1][0]*step if i+1<len(points) else end) if curve=='A03' else min(end,a+step)
                    for t in range(a,b,900):
                        if not lo<=t<hi:continue
                        if t not in output or rank>priority[t]:output[t]=value;priority[t]=rank
                        elif rank==priority[t]:assert abs(output[t]-value)<1e-8,'same-priority conflicting values'
    return dict(data={iso(t):v for t,v in sorted(output.items())},native_resolution_seconds=sorted(resolutions),
                curves=sorted(curves),document_areas=[list(p) for p in areas],notes=notes)
def get(a,b,label,start,end):
    global TOKEN
    lo,hi=epoch(start),epoch(end);CACHE=HERE/'quellen';CACHE.mkdir(parents=True,exist_ok=True)
    path=CACHE/f'{a}_{b}_{label}.json.gz'
    if path.exists():return json.loads(gzip.decompress(path.read_bytes()))
    params=dict(documentType='A11',out_Domain=MAP[a],in_Domain=MAP[b],
        periodStart=datetime.fromtimestamp(lo,timezone.utc).strftime('%Y%m%d%H%M'),periodEnd=datetime.fromtimestamp(hi,timezone.utc).strftime('%Y%m%d%H%M'))
    if TOKEN is None:TOKEN=token()
    for attempt in range(3):
        try:
            request='https://web-api.tp.entsoe.eu/api?'+urllib.parse.urlencode(dict(params,securityToken=TOKEN))
            with urllib.request.urlopen(request,timeout=100) as response:raw=response.read()
            break
        except urllib.error.HTTPError as error:
            if error.code==400:raw=error.read();break
            if attempt==2:raise RuntimeError(f'{a}->{b} HTTP {error.code}') from None
            time.sleep(2)
        except Exception:
            if attempt==2:raise RuntimeError(f'{a}->{b}: request failed, sensitive URL omitted') from None
            time.sleep(2)
    doc=parse(raw,lo,hi);doc.update(source='ENTSO-E Transparency Platform, A11',query=params,from_area=a,to_area=b)
    # Keep only safe normalized metadata, never authenticated request URLs.
    path.write_bytes(gzip.compress(json.dumps(doc,separators=(',',':')).encode(),mtime=0))
    print(a,b,label,len(doc['data']),doc['native_resolution_seconds'],doc['notes'][:1],flush=True)
    return doc
if __name__=='__main__':
    if '--probe' in sys.argv:
        for de in ['DE','DE_LU']:
            for a,b in [(de,'NL'),('NL',de)]:get(a,b,'probe','2026-10-01T00:00Z','2026-10-02T00:00Z')
    else:
        jobs={(a,b,label,start,end) for country,neighbors in NEIGHBORS.items() for label,start,end in PERIODS for area in neighbors for a,b in [(area,country),(country,area)]}
        if any(not (HERE/'quellen'/f'{a}_{b}_{label}.json.gz').exists() for a,b,label,start,end in jobs):TOKEN=token()
        with ThreadPoolExecutor(4) as pool:list(pool.map(lambda j:get(*j),sorted(jobs)))
        for country,neighbors in NEIGHBORS.items():
            target=HERE/country;target.mkdir(exist_ok=True)
            audit=[]
            for label,start,end in PERIODS:
                records=[]
                for area in neighbors:
                    into=get(area,country,label,start,end);out=get(country,area,label,start,end)
                    # Explicit fallback only if geographical Germany has no publication.
                    if area=='DE' and (not into['data'] or not out['data']):
                        into=get('DE_LU',country,label,start,end);out=get(country,'DE_LU',label,start,end)
                    common=into['data'].keys()&out['data'].keys()
                    for t in sorted(common):records.append(dict(datetime=t,resolutioncode='PT15M',controlarea='Germany' if area=='DE' else area,
                        physicalflowatborder=out['data'][t]-into['data'][t]))
                    audit.append(dict(period=label,border=area,n=len(common),from_publication=into['from_area'],to_publication=into['to_area'],
                        native_resolution_seconds=sorted(set(into['native_resolution_seconds']+out['native_resolution_seconds'])),notes=into['notes']+out['notes']))
                (target/(label+'_grenzen.json.gz')).write_bytes(gzip.compress(json.dumps(records,separators=(',',':')).encode(),mtime=0))
            (target/'fluss_quellen.json').write_text(json.dumps(dict(borders=audit,sign='Exports from focus country positive in normalized border rows; analysis reverses to DE->focus positive.',
                method='A11 directions requested separately, strictly paired; 30/60-minute declared interval means repeated only within their validity, never across missing intervals.'),indent=2)+'\n')
