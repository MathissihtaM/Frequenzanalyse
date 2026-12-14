"""Verify the complete requested query inventory and exported platform data."""
import gzip,hashlib,json,math
import plattformen_entsoe as p

def load(path):return json.loads(path.read_text(encoding='utf-8'))
def main():
 report=load(p.ROOT/'daten/berichte/plattformen-entsoe-report.json');catalog=load(p.WEB/'lib/zusatz-plattformen.json')
 expected=set(p.requested_jobs());actual={tuple(r['job']) for r in report['queries']}
 assert actual==expected,dict(missing=len(expected-actual),unexpected=len(actual-expected))
 assert report['requestProcessingComplete'] and not report['failedQueries']
 assert report['queryCount']==len(expected)
 assert report['allQueriesAccepted']==(not report['rejectedQueries'])
 ids=set();points=0;documents={}
 for entry in catalog:
  assert entry['id'] not in ids;ids.add(entry['id']);doc=load(p.WEB/'public'/entry['blobPath']);documents[entry['id']]=doc
  assert doc['unit']==entry['unit'] and doc['areaEic'] in p.AREAS.values() and doc['sourceUrl']
  assert doc['data'] and doc['statusCode'] not in ['A09','A13']
  for key,value in doc['data'].items():
   t=p.epoch(key);assert p.inside(t) and t%60==0 and math.isfinite(value),(entry['id'],key)
   if doc['resolutionSeconds']>=900:assert t%900==0,(entry['id'],key,'native quarter-hour alignment')
   if doc['documentType']=='A53':assert 0<value<=100
  if doc.get('coverageSecondsPerMinute'):
   for key in doc['data']:assert 57<=doc['coverageSecondsPerMinute'][key]<=60
   for key,covered in doc['coverageSecondsPerMinute'].items():
    if covered<57:assert key not in doc['data']
  assert report['series'][entry['id']]['points']==len(doc['data']);points+=len(doc['data'])
 for key,doc in documents.items():
  if key.endswith('-mw'):
   energy=documents[key[:-3]];step=energy['nativeResolutionSeconds'][0]
   assert energy['unit']=='MWh' and doc['unit']=='MW' and len(energy['nativeResolutionSeconds'])==1
   assert set(energy['data'])==set(doc['data'])
   for t,v in energy['data'].items():assert math.isclose(doc['data'][t],v*3600/step,rel_tol=1e-12,abs_tol=1e-9)
 assert points==report['totalValues'] and len(catalog)==report['totalSeries']
 for zone in ['50Hertz','Amprion-Luxemburg','TenneT','TransnetBW']:
  for family in ['igcc-volume','picasso-volume','picasso-price','mari-sa-volume','mari-sa-price']:
   assert any(k.startswith('ep-'+p.local.slug(zone)+'-'+family+'-') for k in ids),(zone,family)
 verified=set()
 def verify_source(row):
  if row.get('splitRequests'):
   for child in row['splitRequests']:verify_source(child)
   assert row['rawSha256']==hashlib.sha256(''.join(child['rawSha256'] for child in row['splitRequests']).encode()).hexdigest()
  elif row.get('cachedFile') and row['cachedFile'] not in verified:
   assert row['cachedFile']==p.Path(row['cachedFile']).name
   raw=gzip.decompress((p.RAW/row['cachedFile']).read_bytes())
   assert hashlib.sha256(raw).hexdigest()==row['rawSha256'];verified.add(row['cachedFile'])
 for row in report['queries']:verify_source(row)
 print(f'{len(catalog)} Plattformreihen, {points:,} Werte, {len(expected)} beantwortete Abfragen, {len(verified)} Originalantworten geprüft; {len(report["rejectedQueries"])} explizite Abfrageablehnungen.')
if __name__=='__main__':main()
