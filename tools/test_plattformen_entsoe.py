"""Meaningful parser checks for native blocks, gaps, energy and area semantics."""
import unittest,tempfile,json,gzip
from pathlib import Path
from unittest.mock import patch
import plattformen_entsoe as p

START='2026-09-16T00:00Z';END='2026-09-16T00:15Z'
def document(ts,proc='A67',kind='A84'):
 return f'<Balancing_MarketDocument><type>{kind}</type><process.processType>{proc}</process.processType><docStatus><value>A02</value></docStatus>{ts}</Balancing_MarketDocument>'.encode()
def series(points,step='PT4S',end=END,extra='',curve='A03'):
 return f'<TimeSeries><businessType>A96</businessType><flowDirection.direction>A01</flowDirection.direction><currency_Unit.name>EUR</currency_Unit.name>{extra}<curveType>{curve}</curveType><Period><timeInterval><start>{START}</start><end>{end}</end></timeInterval><resolution>{step}</resolution>{points}</Period></TimeSeries>'
def point(pos,value,field='activation_Price.amount'):
 return f'<Point><position>{pos}</position>'+('' if value is None else f'<{field}>{value}</{field}>')+'<imbalance_Price.category>A08</imbalance_Price.category></Point>'
def parse(raw,kind='picasso-price'):
 return p.parse(raw,('50Hertz',kind,p.epoch(START),p.epoch(END)))

class ParserTests(unittest.TestCase):
 def build_temp(self,results):
  original_root=p.ROOT
  with tempfile.TemporaryDirectory(dir=p.CACHE) as folder:
   base=Path(folder).resolve();self.assertTrue(base.is_relative_to(original_root.resolve()))
   web=base/'web';local=web/'public/lokal';local.mkdir(parents=True);(web/'lib').mkdir()
   with patch.multiple(p,ROOT=base,WEB=web,LOCAL=local):p.build(results)
   catalog=json.loads((web/'lib/zusatz-plattformen.json').read_text(encoding='utf-8'))
   docs=[json.loads((web/'public'/e['blobPath']).read_text(encoding='utf-8')) for e in catalog]
   report=json.loads((base/'daten/berichte/plattformen-entsoe-report.json').read_text(encoding='utf-8'))
   return docs,report
 def test_a03_missing_point_terminates_price_validity(self):
  raw=document(series(point(1,100)+point(16,None)+point(31,200),end='2026-09-16T00:03Z'))
  doc=next(iter(parse(raw)['series'].values()))
  self.assertEqual(doc['data'],{'2026-09-16T00:00:00Z':100.,'2026-09-16T00:02:00Z':200.})
  self.assertNotIn('2026-09-16T00:01:00Z',doc['data'])
 def test_56_seconds_are_rejected_instead_of_filling(self):
  raw=document(series(point(1,100)+point(15,None),end='2026-09-16T00:01Z'))
  doc=next(iter(parse(raw)['series'].values()))
  self.assertEqual(doc['data'],{});self.assertEqual(doc['coverageSeconds']['2026-09-16T00:00:00Z'],56)
 def test_energy_is_converted_before_duration_weighting(self):
  area=p.AREAS['50Hertz'];extra=f'<quantity_Measure_Unit.name>MWH</quantity_Measure_Unit.name><acquiring_Domain.mRID>{area}</acquiring_Domain.mRID><connecting_Domain.mRID>10Y1001C--00090V</connecting_Domain.mRID>'
  raw=document(series(point(1,.01,'quantity'),end='2026-09-16T00:01Z',extra=extra),proc='A51',kind='B17')
  doc=next(iter(parse(raw,'picasso-volume')['series'].values()))
  self.assertEqual(doc['direction'],'import');self.assertEqual(doc['unit'],'MW')
  self.assertAlmostEqual(doc['data']['2026-09-16T00:00:00Z'],9.)
  self.assertAlmostEqual(doc['data']['2026-09-16T00:00:00Z']/60,.15)
 def test_coarse_a03_is_expanded_only_to_explicit_validity_end(self):
  raw=document(series(point(1,90)+point(3,None),step='PT1M',end='2026-09-16T00:04Z'))
  doc=next(iter(parse(raw)['series'].values()))
  self.assertEqual(doc['data'],{'2026-09-16T00:00:00Z':90.,'2026-09-16T00:01:00Z':90.})
 def test_a01_does_not_fill_missing_position(self):
  raw=document(series(point(1,90)+point(3,110),step='PT1M',end='2026-09-16T00:04Z',curve='A01'))
  doc=next(iter(parse(raw)['series'].values()))
  self.assertEqual(list(doc['data']),['2026-09-16T00:00:00Z','2026-09-16T00:02:00Z'])
 def test_acknowledgement_is_missing_data_not_zero(self):
  doc=parse(b'<Acknowledgement_MarketDocument><Reason><text>No matching data found</text></Reason></Acknowledgement_MarketDocument>')
  self.assertEqual(doc['series'],{});self.assertTrue(doc['notes'])
 def test_jobs_stay_in_measurement_windows_and_daily_queries_fit(self):
  jobs=p.requested_jobs(kinds=['picasso-volume'])
  for zone,kind,a,b in jobs:
   self.assertLessEqual(b-a,86400)
   self.assertTrue(any(lo<=a<b<=hi for lo,hi in p.WINDOWS))
 def test_energy_and_power_stay_separate_and_curve_migration_does_not_duplicate(self):
  extra=f'<quantity_Measure_Unit.name>MWH</quantity_Measure_Unit.name><acquiring_Domain.mRID>{p.AREAS["50Hertz"]}</acquiring_Domain.mRID><connecting_Domain.mRID>10Y1001C--00119X</connecting_Domain.mRID>'
  results=[]
  for curve in ['A01','A03']:
   raw=document(series(point(1,2,'quantity'),step='PT15M',extra=extra,curve=curve),proc='A63',kind='B17')
   result=parse(raw,'igcc-volume');result['job']=['50Hertz','igcc-volume',p.epoch(START),p.epoch(END)];results.append(result)
  docs,report=self.build_temp(results)
  self.assertEqual(len(docs),2)
  self.assertEqual(next(d for d in docs if d['unit']=='MWh')['data']['2026-09-16T00:00:00Z'],2)
  self.assertEqual(next(d for d in docs if d['unit']=='MW')['data']['2026-09-16T00:00:00Z'],8)
 def test_real_price_export_matches_independent_second_expansion(self):
  path=p.CACHE/'DE_50HZ-price-A67.xml.gz'
  if not path.exists():self.skipTest('Optional official source sample is not cached')
  raw=gzip.decompress(path.read_bytes());result=parse(raw)
  roots=list(p.documents(raw));seconds={}
  for root in roots:
   for ts in root.findall('TimeSeries'):
    if ts.findtext('flowDirection.direction')!='A01':continue
    for period in ts.findall('Period'):
     start=p.epoch(period.findtext('timeInterval/start'));end=p.epoch(period.findtext('timeInterval/end'))
     rows=sorted((int(point.findtext('position')),point.findtext('activation_Price.amount')) for point in period.findall('Point'))
     for i,(position,value) in enumerate(rows):
      if value is None:continue
      a=start+(position-1)*4;b=start+(rows[i+1][0]-1)*4 if i+1<len(rows) else end
      for second in range(a,b):seconds[second]=float(value)
  expected={}
  for minute in range(p.epoch(START),p.epoch(END),60):
   values=[seconds[t] for t in range(minute,minute+60) if t in seconds]
   if len(values)>=57:expected[p.iso(minute)]=sum(values)/len(values)
  actual=next(s['data'] for s in result['series'].values() if s['direction']=='A01')
  self.assertEqual(set(expected),set(actual))
  for key in expected:self.assertAlmostEqual(expected[key],actual[key],places=8)
 def test_event_union_and_cancellation_use_latest_revision(self):
  def event(docid,revision,status,a,b):
   xml=f'<Unavailability_MarketDocument><mRID>{docid}</mRID><revisionNumber>{revision}</revisionNumber><process.processType>A51</process.processType><docStatus><value>{status}</value></docStatus><TimeSeries><businessType>C47</businessType><start_DateAndOrTime.date>2026-09-16</start_DateAndOrTime.date><start_DateAndOrTime.time>{a}</start_DateAndOrTime.time><end_DateAndOrTime.date>2026-09-16</end_DateAndOrTime.date><end_DateAndOrTime.time>{b}</end_DateAndOrTime.time></TimeSeries></Unavailability_MarketDocument>'.encode()
   result=parse(xml,'picasso-fallback-c47');result['job']=['50Hertz','picasso-fallback-c47',p.epoch(START),p.epoch(END)];return result
  a=event('a',1,'A02','00:00:00Z','00:00:30Z');b=event('b',1,'A02','00:00:30Z','00:01:00Z')
  docs,report=self.build_temp([a,b]);self.assertEqual(docs[0]['data']['2026-09-16T00:00:00Z'],100)
  cancelled=event('a',2,'A09','00:00:00Z','00:00:30Z')
  docs,report=self.build_temp([a,b,cancelled]);self.assertEqual(docs[0]['data']['2026-09-16T00:00:00Z'],50)
  self.assertEqual(report['eventCount'],1)
 def test_real_four_second_energy_reconciles_with_published_minute_power(self):
  path=p.CACHE/'DE50-oct18-hour-volume.xml.gz'
  if not path.exists():self.skipTest('Optional official energy sample is not cached')
  raw=gzip.decompress(path.read_bytes());a=p.epoch('2026-10-18T00:00Z');b=a+3600
  result=p.parse(raw,('50Hertz','picasso-volume',a,b));expected={}
  for root in p.documents(raw):
   for ts in root.findall('TimeSeries'):
    self.assertEqual(ts.findtext('quantity_Measure_Unit.name'),'MWH')
    direction='import' if ts.findtext('acquiring_Domain.mRID')==p.AREAS['50Hertz'] else 'export'
    for period in ts.findall('Period'):
     start=p.epoch(period.findtext('timeInterval/start'));self.assertEqual(period.findtext('resolution'),'PT4S')
     for point in period.findall('Point'):
      t=start+(int(point.findtext('position'))-1)*4;v=point.findtext('quantity')
      if v is not None:expected.setdefault((direction,t//60*60),[]).append(float(v))
  count=0
  for (direction,t),values in expected.items():
   if len(values)!=15:continue
   actual=next(doc['data'][p.iso(t)] for doc in result['series'].values() if doc['direction']==direction)
   self.assertAlmostEqual(actual,sum(values)*60,places=8);count+=1
  self.assertGreater(count,0)
if __name__=='__main__':unittest.main()
