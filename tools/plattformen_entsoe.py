"""Import ENTSO-E IGCC/PICASSO/MARI publications for the measurement windows.

No credentials are saved. Native XML/ZIP responses are compressed locally;
4-second interval values are aggregated with their actual duration, not filled.
"""
from __future__ import annotations
from projektpfade import ROOT as PROJECT_ROOT
from collections import defaultdict,Counter
from concurrent.futures import ThreadPoolExecutor,as_completed
from datetime import datetime,timedelta,timezone
from pathlib import Path
import argparse,gzip,hashlib,io,json,math,re,time,threading,urllib.request,urllib.parse,urllib.error,xml.etree.ElementTree as ET,zipfile
import kontinentaleuropa_abrufen as api
import regelleistung_aufbereiten as local

ROOT=PROJECT_ROOT;WEB=ROOT/'editor/web';LOCAL=WEB/'public/lokal'
CACHE=ROOT/'.comparison-cache/entsoe-platforms';RAW=CACHE/'raw';NORMAL=CACHE/'normalized'
RAW.mkdir(parents=True,exist_ok=True);NORMAL.mkdir(parents=True,exist_ok=True)
AREAS={'50Hertz':'10YDE-VE-------2','Amprion-Luxemburg':'10Y1001C--00002H','TenneT':'10YDE-EON------1','TransnetBW':'10YDE-ENBW-----N'}
REGIONS={'IGCC':'10Y1001C--00119X','PICASSO':'10Y1001C--00090V','MARI':'10Y1001C--00085O'}
AREAS.update({'Plattform '+name:eic for name,eic in REGIONS.items()})
FAMILIES={
 'igcc-volume':('IGCC','Netting','B17','A63',False),
 'picasso-volume':('PICASSO','Austausch','B17','A51',True),
 'mari-sa-volume':('MARI','Austausch · geplante Aktivierung','B17','A60',False),
 'mari-da-volume':('MARI','Austausch · direkte Aktivierung','B17','A61',False),
 'picasso-price':('PICASSO','Grenzpreis · zentrale Auswahl','A84','A67',True),
 'picasso-local-price':('PICASSO','Preis · lokale Auswahl','A84','A68',False),
 'mari-sa-price':('MARI','Grenzpreis · geplante Aktivierung','A84','A60',False),
 'mari-da-price':('MARI','Grenzpreis · direkte Aktivierung','A84','A61',False),
 'picasso-elastic':('PICASSO','Elastische Nachfrage','A37','A51',False),
 'mari-elastic':('MARI','Elastische Nachfrage','A37','A47',False),
}
EVENTS={'C47':'Trennung','A53':'Geplante Wartung','A54':'Ungeplanter Ausfall','A83':'Algorithmus ohne Lösung / Abbruch'}
for platform,proc in [('IGCC','A63'),('PICASSO','A51'),('MARI','A47')]:
 for code,label in EVENTS.items():FAMILIES[platform.lower()+'-fallback-'+code.lower()]=(platform,'Fallback · '+label,'A53',proc,False)
SOURCE='https://transparency.entsoe.eu/'
GUIDE='https://documenter.getpostman.com/view/7009892/2s93JtP3F6'
TOKEN='';PARSER=2
REQUESTS_PER_SECOND=2.;RATE_LOCK=threading.Lock();NEXT_REQUEST=0.
def throttle():
 global NEXT_REQUEST
 with RATE_LOCK:
  now=time.monotonic();delay=max(0,NEXT_REQUEST-now);NEXT_REQUEST=max(now,NEXT_REQUEST)+1/REQUESTS_PER_SECOND
 if delay:time.sleep(delay)
def epoch(s):
 t=datetime.fromisoformat(s.replace('Z','+00:00'))
 if t.tzinfo is None:raise ValueError('ENTSO-E timestamp lacks timezone')
 return int(t.timestamp())
def iso(t):return datetime.fromtimestamp(t,timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
WINDOWS=[(int(a.timestamp()),int(b.timestamp())) for a,b in local.WINDOWS]
def inside(t):return any(a<=t<b for a,b in WINDOWS)
def strip(root):
 for n in root.iter():n.tag=n.tag.split('}')[-1]
 return root
def documents(raw):
 if raw[:2]==b'PK':
  with zipfile.ZipFile(io.BytesIO(raw)) as z:
   for n in z.namelist():
    if n.lower().endswith('.xml'):yield strip(ET.fromstring(z.read(n)))
 else:yield strip(ET.fromstring(raw))
def transient_error(roots):
 return any(root.tag=='Acknowledgement_MarketDocument' and any(term in ' '.join(n.text or '' for n in root.findall('.//Reason/text')).lower() for term in ['unexpected error','timeout','i/o error','temporarily unavailable']) for root in roots)
def step_seconds(value):
 m=re.fullmatch(r'PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?',value or '')
 if not m:raise ValueError('Unsupported native resolution '+str(value))
 result=int(m[1] or 0)*3600+int(m[2] or 0)*60+int(m[3] or 0)
 if result<=0:raise ValueError('Invalid native resolution')
 return result
def numeric(s):
 if s is None:return None
 v=float(s)
 return v if math.isfinite(v) else None
def request_params(zone,kind,lo,hi):
 platform,label,doc,proc,daily=FAMILIES[kind];area=AREAS[zone]
 p=dict(documentType=doc,processType=proc,periodStart=datetime.fromtimestamp(lo,timezone.utc).strftime('%Y%m%d%H%M'),periodEnd=datetime.fromtimestamp(hi,timezone.utc).strftime('%Y%m%d%H%M'))
 if doc=='B17':p['controlArea_Domain']=area
 elif doc=='A84':p.update(controlArea_Domain=area,businessType='A96' if platform=='PICASSO' else 'A97',Standard_MarketProduct='A01')
 elif doc=='A37':p.update(Acquiring_Domain=area,businessType='B75')
 elif doc=='A53':p.update(biddingZone_Domain=area,businessType=kind.split('-')[-1].upper())
 return p
def requested_jobs(areas=None,kinds=None):
 jobs=[]
 for zone in (areas or AREAS):
  for kind in (kinds or FAMILIES):
   if zone.startswith('Plattform '):
    if '-fallback-' not in kind or kind.endswith('-c47') or FAMILIES[kind][0]!=zone.removeprefix('Plattform '):continue
   elif '-fallback-' in kind and not kind.endswith('-c47'):continue
   daily=FAMILIES[kind][4]
   for lo,hi in WINDOWS:
    t=lo
    while t<hi:
     d=datetime.fromtimestamp(t,timezone.utc)
     boundary=(d.replace(hour=0,minute=0,second=0,microsecond=0)+timedelta(days=1)) if daily else datetime(d.year+(d.month==12),d.month%12+1,1,tzinfo=timezone.utc)
     end=min(hi,int(boundary.timestamp()))
     # API query precision is minutes; every measurement window is minute aligned.
     jobs.append((zone,kind,t,end));t=end
 return sorted(set(jobs))
def job_key(job):
 zone,kind,lo,hi=job
 return local.slug(zone)+'-'+kind+'-'+datetime.fromtimestamp(lo,timezone.utc).strftime('%Y%m%dT%H%M')+'-'+datetime.fromtimestamp(hi,timezone.utc).strftime('%Y%m%dT%H%M')
def fetch(job,download=False,retry=False):
 key=job_key(job);p=RAW/(key+'.xml.gz');normal=NORMAL/(key+'.json.gz');params=request_params(*job);parsed_roots=None
 if normal.exists() and not retry:
  result=json.loads(gzip.decompress(normal.read_bytes()))
  if result.get('parserVersion')==PARSER:return result
 raw=None
 if p.exists():
  raw=gzip.decompress(p.read_bytes());parsed_roots=list(documents(raw))
  if transient_error(parsed_roots):
   if not download:raise RuntimeError('Cached transient API error requires a fresh download: '+key)
   p.unlink();raw=None;parsed_roots=None
 # The high-resolution volume backend frequently hits its internal five-second
 # deadline on a whole day. Reuse complete cached days; request new days in
 # six-hour pieces, preserving the requested parent window and all source hashes.
 if raw is None and download and job[1]=='picasso-volume' and datetime.fromtimestamp(job[2],timezone.utc).year>=2026 and job[3]-job[2]>21600:return split_fetch(job,download)
 if raw is None:
  if not download:raise FileNotFoundError(key)
  for attempt in range(3):
   try:
    throttle()
    url='https://web-api.tp.entsoe.eu/api?'+urllib.parse.urlencode(dict(params,securityToken=TOKEN))
    try:
     with urllib.request.urlopen(url,timeout=45) as r:raw=r.read()
    except urllib.error.HTTPError as error:
     raw=error.read()
     if error.code!=400:raise ValueError('HTTP '+str(error.code)) from None
    raw=raw.replace(TOKEN.encode(),b'[REDACTED]') if TOKEN else raw
    roots=list(documents(raw))
    if not roots:raise ValueError('Empty ENTSO-E archive')
    if transient_error(roots):
     if FAMILIES[job[1]][4] and job[3]-job[2]>3600:return split_fetch(job,download)
     raise ValueError('Transient ENTSO-E backend error')
    parsed_roots=roots
    break
   except (ValueError,ET.ParseError,TimeoutError,urllib.error.URLError):
    if attempt==2:
     if FAMILIES[job[1]][4] and job[3]-job[2]>3600:return split_fetch(job,download)
     raise RuntimeError('ENTSO-E download failed after three attempts: '+key) from None
    time.sleep(2*(attempt+1))
  p.write_bytes(gzip.compress(raw,mtime=0))
 result=parse(raw,job,parsed_roots)
 result.update(parserVersion=PARSER,job=list(job),query=params,rawSha256=hashlib.sha256(raw).hexdigest(),rawBytes=len(raw),cachedFile=p.name)
 normal.write_bytes(gzip.compress(json.dumps(result,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode(),mtime=0))
 return result
def split_fetch(job,download):
 zone,kind,lo,hi=job;mid=((lo+hi)//120)*60
 pieces=[fetch((zone,kind,lo,mid),download),fetch((zone,kind,mid,hi),download)]
 result=dict(parserVersion=PARSER,job=list(job),query=request_params(*job),series={},events=[],notes=[],nativeResolutionSeconds=[],explicitEmptyPointCounts={},resolvedDuplicateIntervals=0,rawBytes=sum(p['rawBytes'] for p in pieces),splitRequests=[{k:v for k,v in p.items() if k not in ['series','events']} for p in pieces])
 result['rawSha256']=hashlib.sha256(''.join(p['rawSha256'] for p in pieces).encode()).hexdigest()
 result['rawHashMeaning']='SHA256 of concatenated child source hashes; original responses are the splitRequests'
 for piece in pieces:
  result['events'].extend(piece['events']);result['notes'].extend(piece['notes']);result['nativeResolutionSeconds']=sorted(set(result['nativeResolutionSeconds']+piece['nativeResolutionSeconds']))
  for sid,doc in piece['series'].items():
   if sid not in result['series']:result['series'][sid]=dict(doc,data=dict(doc['data']),coverageSeconds=dict(doc.get('coverageSeconds',{})))
   else:
    target=result['series'][sid]
    for t,v in doc['data'].items():
     if t in target['data'] and target['data'][t]!=v:raise ValueError('Conflicting split boundary')
     target['data'][t]=v
    target['coverageSeconds'].update(doc.get('coverageSeconds',{}))
 path=NORMAL/(job_key(job)+'.json.gz');path.write_bytes(gzip.compress(json.dumps(result,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode(),mtime=0))
 return result
def parse(raw,job,parsed_roots=None):
 zone,kind,lo,hi=job;platform,label,doctype,proc,daily=FAMILIES[kind]
 series={};notes=[];events=[];native=set();unknown=Counter();overlaps=0
 # Store native intervals first so revisions cannot double-count time or energy.
 observations=defaultdict(dict);metas={};priorities={}
 for root in (parsed_roots if parsed_roots is not None else documents(raw)):
  if root.tag=='Acknowledgement_MarketDocument':
   reason='; '.join(n.text or '' for n in root.findall('.//Reason/text'))
   if kind=='picasso-elastic' and 'provided parameters do not match' in reason:
    notes.append('QUERY REJECTED (not an empty dataset): '+reason);continue
   if 'No matching data' not in reason:raise ValueError(reason)
   notes.append(reason);continue
  if root.findtext('process.processType') not in [None,proc]:raise ValueError('Unexpected process type')
  status=root.findtext('docStatus/value','unspecified');revision=int(root.findtext('revisionNumber','1'))
  priority=(revision,root.findtext('createdDateTime',''))
  if doctype=='A53':
   # Preserve event records as records: absence of a record does not become zero.
   events.append(dict(documentId=root.findtext('mRID'),revision=revision,status=status,xml=ET.tostring(root,encoding='unicode')))
   continue
  time_series=root.findall('TimeSeries')+root.findall('Bid_TimeSeries')
  if not time_series:raise ValueError('Unrecognized non-empty document schema '+root.tag)
  for ts in time_series:
   curve=ts.findtext('curveType','A01')
   if curve not in ['A01','A03']:raise ValueError('Unsupported curve type '+curve)
   acquiring=ts.findtext('acquiring_Domain.mRID');connecting=ts.findtext('connecting_Domain.mRID')
   direction=ts.findtext('flowDirection.direction','unspecified')
   if doctype=='B17':
    if acquiring==AREAS[zone]:direction='import'
    elif connecting==AREAS[zone]:direction='export'
    else:raise ValueError('Unrelated acquiring/connecting area')
   extra={n.tag:n.text for n in ts if n.tag not in ['Period','mRID']}
   if doctype=='A37':extra['bidId']=ts.findtext('mRID')
   identity_cache={}
   for period in ts.findall('Period'):
    start=epoch(period.findtext('timeInterval/start'));end=epoch(period.findtext('timeInterval/end'));step=step_seconds(period.findtext('resolution'));native.add(step)
    points=sorted([(int(p.findtext('position')),p) for p in period.findall('Point')],key=lambda p:p[0])
    for i,(position,point) in enumerate(points):
     a=start+(position-1)*step;b=(start+(points[i+1][0]-1)*step if i+1<len(points) else end) if curve=='A03' else min(a+step,end)
     if b<=lo or a>=hi:continue
     if not start<=a<b<=end:raise ValueError('Invalid point interval')
     category=point.findtext('imbalance_Price.category','unspecified')
     fields={'B17':['quantity'],'A84':['activation_Price.amount'],'A37':['quantity.quantity','quantity','price.amount','energy_Price.amount']}[doctype]
     for field in fields:
      value=numeric(point.findtext(field))
      # Explicit empty A03 points terminate valid spans; do not carry across them.
      if value is None:unknown[field]+=1;continue
      signature=(category,field)
      if signature not in identity_cache:
       identity=(direction,status,category,field,tuple(sorted(extra.items())))
       identity_cache[signature]=hashlib.sha256(json.dumps(identity).encode()).hexdigest()[:12]
      sid=identity_cache[signature]
      metas[sid]=dict(direction=direction,status=status,category=category,field=field,metadata=extra)
      marker=(sid,a,b)
      if marker in priorities:
       previous=observations[sid].get((a,b))
       if priority==priorities[marker] and previous!=(value,step):raise ValueError('Conflicting equal-priority intervals')
       if priority<priorities[marker]:continue
       overlaps+=1
      observations[sid][(a,b)]=(value,step);priorities[marker]=priority
 for sid,spans in observations.items():
  meta=metas[sid];field=meta['field'];unit=meta['metadata'].get('quantity_Measure_Unit.name')
  is_energy=field in ['quantity','quantity.quantity','secondaryQuantity'] and unit=='MWH'
  is_price='Price' in field or field=='price.amount'
  if is_price and meta['metadata'].get('currency_Unit.name') not in [None,'EUR']:raise ValueError('Non-EUR price requires explicit currency treatment')
  if not is_price and field in ['quantity','quantity.quantity','secondaryQuantity'] and unit not in ['MWH','MAW']:raise ValueError('Unsupported quantity unit '+str(unit))
  bucket=defaultdict(lambda:[0.,0]);native_values={}
  for (a,b),(value,step) in sorted(spans.items()):
   if step>=60:
    # Expand only the explicit A03 validity interval at its native resolution.
    # Never extend a value past a missing point or the declared period end.
    for t in range(a,b,step):
     if not lo<=t<hi:continue
     if t in native_values and native_values[t]!=value:raise ValueError('Conflicting native values')
     native_values[t]=value
   else:
    # MWh values represent energy over the declared native resolution.
    rate=value*3600/step if is_energy else value
    for t in range(max(a,lo)//60*60,min(b,hi),60):
     covered=max(0,min(b,hi,t+60)-max(a,lo,t))
     bucket[t][0]+=rate*covered;bucket[t][1]+=covered
  if bucket and native_values:raise ValueError('Mixed minute and coarse native resolutions within one job')
  if bucket:
   values={iso(t):round(s/n,10) for t,(s,n) in bucket.items() if n>=57}
   counts={iso(t):n for t,(s,n) in bucket.items()}
   if any(n>60 for s,n in bucket.values()):raise ValueError('Overlapping observations overcount a minute')
   output_unit='MW' if is_energy or unit=='MAW' else 'EUR/MWh'
   series[sid]=dict(**meta,data=values,coverageSeconds=counts,nativeResolutionSeconds=sorted(native),resolutionSeconds=60,unit=output_unit,conversion='MWh / native interval → MW; duration-weighted 60-second mean' if is_energy else 'Duration-weighted 60-second mean',rejectedMinutes=sum(n<57 for s,n in bucket.values()))
  else:
   values={iso(t):v for t,v in native_values.items()}
   output_unit='EUR/MWh' if is_price else ('MWh' if is_energy else 'MW')
   series[sid]=dict(**meta,data=values,nativeResolutionSeconds=sorted(native),resolutionSeconds=min(native) if native else None,unit=output_unit)
 return dict(series=series,events=events,notes=notes,nativeResolutionSeconds=sorted(native),explicitEmptyPointCounts=dict(unknown),resolvedDuplicateIntervals=overlaps)
def build(results,requested_count=None,failures=None):
 results=sorted(results,key=lambda row:tuple(row['job']))
 merged={};summaries=[];events=[]
 for result in results:
  zone,kind,lo,hi=result['job'];summaries.append({k:v for k,v in result.items() if k not in ['series','events']})
  events.extend(dict(zone=zone,family=kind,**event) for event in result['events'])
  for sid,doc in result['series'].items():
   # Curve encoding may migrate from A01 to A03 without changing the metric.
   # Keep its semantics in the parser while joining equal physical series.
   metadata={k:v for k,v in doc['metadata'].items() if k!='curveType'}
   identity=(doc['direction'],doc['status'],doc['category'],doc['field'],tuple(sorted(metadata.items())))
   canonical=hashlib.sha256(json.dumps(identity).encode()).hexdigest()[:12]
   key='ep-'+local.slug(zone)+'-'+kind+'-'+canonical
   if key not in merged:merged[key]=dict(zone=zone,family=kind,curveTypesObserved={doc['metadata'].get('curveType','A01')},**doc)
   else:
    target=merged[key]
    target['curveTypesObserved'].add(doc['metadata'].get('curveType','A01'))
    if target['unit']!=doc['unit'] or target['resolutionSeconds']!=doc['resolutionSeconds']:raise ValueError('Inconsistent time series definition '+key)
    for t,v in doc['data'].items():
     if t in target['data'] and abs(target['data'][t]-v)>1e-8:raise ValueError('Conflicting query boundaries')
     target['data'][t]=v
    target.setdefault('coverageSeconds',{}).update(doc.get('coverageSeconds',{}))
    target['nativeResolutionSeconds']=sorted(set(target['nativeResolutionSeconds']+doc['nativeResolutionSeconds']))
 # Fallbacks are event records, not regular measurements. Retain the latest
 # revision per document; cancelled/withdrawn notices create no active indicator.
 latest={}
 for event in events:
  root=strip(ET.fromstring(event['xml']));marker=(event['zone'],event['family'],event['documentId'])
  rank=(event['revision'],root.findtext('createdDateTime',''))
  if marker not in latest or rank>latest[marker][0]:latest[marker]=(rank,event,root)
 event_records=[];event_spans=defaultdict(lambda:defaultdict(list))
 for rank,event,root in latest.values():
  if event['status'] in ['A09','A13']:continue
  for ts in root.findall('TimeSeries'):
   def event_time(prefix):
    d=ts.findtext(prefix+'_DateAndOrTime.date');clock=ts.findtext(prefix+'_DateAndOrTime.time')
    return epoch(d+'T'+clock) if d and clock else None
   a=event_time('start');b=event_time('end')
   if a is None or b is None:
    a=root.findtext('unavailability_Time_Period.timeInterval/start');b=root.findtext('unavailability_Time_Period.timeInterval/end')
    if not a or not b:raise ValueError('Fallback event without valid dates')
    a,b=epoch(a),epoch(b)
   if b<=a:raise ValueError('Invalid fallback event interval')
   event_records.append(dict(zone=event['zone'],family=event['family'],documentId=event['documentId'],revision=event['revision'],status=event['status'],start=iso(a),endExclusive=iso(b),reasonCode=ts.findtext('Reason/code'),reasonText=ts.findtext('Reason/text')))
   key='ep-'+local.slug(event['zone'])+'-'+event['family']+'-'+local.slug(event['status'])
   if key not in merged:merged[key]=dict(zone=event['zone'],family=event['family'],unit='%',data={},direction='unspecified',status=event['status'],category='unspecified',field='eventCoverage',metadata={},nativeResolutionSeconds=[],resolutionSeconds=60)
   for lo,hi in WINDOWS:
    for t in range(max(a,lo)//60*60,min(b,hi),60):
     if not inside(t):continue
     covered=max(0,min(b,hi,t+60)-max(a,lo,t))
     if covered:event_spans[key][t].append((max(a,lo,t),min(b,hi,t+60)))
 for key,minutes in event_spans.items():
  for t,spans in minutes.items():
   covered=0;last=None
   for a,b in sorted(spans):
    if last is None:covered+=b-a;last=b
    elif b>last:covered+=b-max(a,last);last=b
   merged[key]['data'][iso(t)]=100*covered/60
 # Native interval energies are retained; add a separate power representation
 # only when one unambiguous original interval duration is available.
 for key,doc in list(merged.items()):
  if doc['unit']=='MWh' and len(doc['nativeResolutionSeconds'])==1:
   step=doc['nativeResolutionSeconds'][0]
   merged[key+'-mw']=dict(doc,unit='MW',data={t:v*3600/step for t,v in doc['data'].items()},powerDerivedFrom=key)
 catalog=[];info={};audit={}
 direction_labels={'import':'Import','export':'Export','A01':'positiv','A02':'negativ','A03':'symmetrisch','unspecified':'ohne Richtungskennung'}
 status_labels={'A01':'vorläufig','A02':'endgültig','A05':'aktiv','A09':'storniert','A13':'zurückgezogen','unspecified':'Status nicht angegeben'}
 for key,doc in merged.items():
  if not doc['data']:continue
  platform,label,*_=FAMILIES[doc['family']]
  name=platform+' · '+doc['zone']+' · '+label+' · '+direction_labels.get(doc['direction'],doc['direction'])+' · '+status_labels.get(doc['status'],doc['status'])
  if doc['field'] not in ['quantity','activation_Price.amount']:name+=' · '+{'eventCoverage':'gemeldeter Ereigniszeitanteil','quantity.quantity':'Nachfragemenge','energy_Price.amount':'Nachfragepreis','price.amount':'Preis'}.get(doc['field'],doc['field'])
  if doc['metadata'].get('bidId'):name+=' · Nachfrage '+doc['metadata']['bidId']
  if doc.get('powerDerivedFrom'):name+=' · mittlere Leistung'
  if doc['category']!='unspecified':name+=' · '+{'A08':'CBMP','A07':'einheitlicher Grenzpreis','A06':'mittlerer Gebotspreis'}.get(doc['category'],doc['category'])
  description=name+'. ENTSO-E-Originalwerte für die vorhandenen Messzeiträume. Mengenrichtungen beziehen sich auf das genannte Gebiet; keine Addition von Import und Export. Fehlende Werte bleiben fehlend. A03-Blöcke gelten nur bis zum nächsten veröffentlichten Punkt; explizit leere Punkte unterbrechen sie.'
  if doc['resolutionSeconds']==60:description+=' 60-Sekunden-Mittel, zeitgewichtet, mindestens 57 von 60 gültigen Sekunden. 4-Sekunden-Energiewerte in MWh werden vor der Mittelung in mittlere MW umgerechnet.'
  elif doc.get('powerDerivedFrom'):description+=' Mittlere Leistung = veröffentlichte Intervallenergie × 3600 / ursprüngliche Intervalllänge in Sekunden. Original-MWh stehen separat zur Verfügung.'
  else:description+=' Ursprüngliche Intervallauflösung; MWh sind Energie je Intervall, nicht MW.'
  if doc['zone']=='Amprion-Luxemburg':description+=' Gebiet umfasst Amprion und Luxemburg; keine reine deutsche Länderreihe.'
  if doc['field']=='eventCoverage':description=name+'. Anteil der Minute mit mindestens einem veröffentlichten Fallback-Ereignis. Nur positive Ereignisintervalle werden gezeigt; außerhalb veröffentlichter Ereignisse bleibt die Reihe fehlend. Neueste Dokumentrevision; stornierte/zurückgezogene Meldungen nicht als aktiv dargestellt.'
  values=dict(sorted(doc['data'].items()));out=dict(title=name,unit=doc['unit'],data=values,source='ENTSO-E Transparency Platform · '+platform,sourceUrl=SOURCE,description=description,areaEic=AREAS[doc['zone']],nativeResolutionSeconds=doc['nativeResolutionSeconds'],resolutionSeconds=doc['resolutionSeconds'],entsoeMetadata={k:v for k,v in doc['metadata'].items() if k!='curveType'},curveTypesObserved=sorted(doc.get('curveTypesObserved',[])),statusCode=doc['status'],processType=FAMILIES[doc['family']][3],documentType=FAMILIES[doc['family']][2],priceCategory=doc['category'])
  if doc.get('coverageSeconds'):out['coverageSecondsPerMinute']=doc['coverageSeconds']
  if doc.get('powerDerivedFrom'):out.update(derivedFrom='lokal/'+doc['powerDerivedFrom']+'.json',conversionFactor=3600/doc['nativeResolutionSeconds'][0])
  local.dump(LOCAL/(key+'.json'),out)
  catalog.append(dict(id=key,label=name,shortLabel=name,unit=doc['unit'],zone='DE_LU',category='markt',group='Regelenergie · ENTSO-E · '+platform,blobPath='lokal/'+key+'.json'))
  info['lokal/'+key+'.json']=dict(description=description,source=out['source'],sourceUrl=SOURCE)
  coverage=[]
  for a,b in WINDOWS:coverage.append(dict(start=iso(a),endExclusive=iso(b),available=sum(a<=epoch(t)<b for t in values)))
  audit[key]=dict(label=name,unit=doc['unit'],points=len(values),nativeResolutionSeconds=doc['nativeResolutionSeconds'],coverage=coverage)
 # Remove only obsolete files from this importer's own prior catalog.
 oldpath=WEB/'lib/zusatz-plattformen.json'
 if oldpath.exists():
  retained={e['blobPath'] for e in catalog}
  for entry in json.loads(oldpath.read_text(encoding='utf-8')):
   if entry['blobPath'] not in retained and entry['blobPath'].startswith('lokal/ep-'):(WEB/'public'/entry['blobPath']).unlink(missing_ok=True)
 catalog.sort(key=lambda entry:(entry['group'],entry['label'],entry['id']))
 local.dump(oldpath,catalog);local.dump(WEB/'lib/plattformen-info.json',dict(sorted(info.items())))
 rejected=[r['job'] for r in results if any('QUERY REJECTED' in note for note in r['notes'])]
 local.dump(ROOT/'daten/berichte/plattformen-entsoe-report.json',dict(areas=AREAS,windows=[(iso(a),iso(b)) for a,b in WINDOWS],requestedQueryCount=requested_count if requested_count is not None else len(results),queryCount=len(results),failedQueries=failures or [],rejectedQueries=rejected,requestProcessingComplete=not failures and (requested_count is None or requested_count==len(results)),allQueriesAccepted=not failures and not rejected,queries=summaries,series=audit,totalSeries=len(catalog),totalValues=sum(d['points'] for d in audit.values()),eventCount=len(event_records),events=event_records,rawEventDocuments=events))
 print('Published',len(catalog),'series;',sum(d['points'] for d in audit.values()),'values;',len(events),'event records',flush=True)
def main():
 global TOKEN,REQUESTS_PER_SECOND
 p=argparse.ArgumentParser();p.add_argument('--download',action='store_true');p.add_argument('--workers',type=int,default=6);p.add_argument('--core-only',action='store_true');p.add_argument('--aux-only',action='store_true');p.add_argument('--download-only',action='store_true');p.add_argument('--requests-per-second',type=float,default=2.);args=p.parse_args()
 if not 0<args.requests_per_second<=3:raise ValueError('Request rate must be in (0, 3]')
 REQUESTS_PER_SECOND=args.requests_per_second
 kinds=[k for k in FAMILIES if '-fallback-' not in k and '-elastic' not in k and '-local-price' not in k] if args.core_only else list(FAMILIES)
 if args.aux_only:kinds=[k for k in FAMILIES if '-fallback-' in k or '-elastic' in k or '-local-price' in k]
 jobs=requested_jobs(kinds=kinds);print('Requested',len(jobs),'queries',flush=True)
 if args.download:TOKEN=api.token()
 results=[];failures=[]
 with ThreadPoolExecutor(args.workers) as pool:
  futures={pool.submit(fetch,j,args.download,False):j for j in jobs}
  for i,future in enumerate(as_completed(futures),1):
   job=futures[future]
   try:results.append(future.result())
   except Exception as e:failures.append(dict(job=list(job),error=str(e)));print('FAILED',job_key(job),type(e).__name__,flush=True)
   if i%20==0 or i==len(jobs):print(i,'/',len(jobs),'queries;',len(failures),'failures',flush=True)
 local.dump(CACHE/('download-failures-'+('aux' if args.aux_only else 'core' if args.core_only else 'all')+'.json'),failures)
 if args.download_only:
  if failures:raise SystemExit('Some queries failed')
  return
 build(results,len(jobs),failures)
 if failures:raise SystemExit('Some queries failed; see .comparison-cache/entsoe-platforms/download-failures.json')
if __name__=='__main__':main()
