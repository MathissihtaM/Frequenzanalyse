"""Independent checks of imported official data, including UTC/DST and raw means."""
from pathlib import Path
from datetime import datetime,timezone
import csv,gzip,io,json,math,zipfile
import openpyxl
import regelleistung_aufbereiten as core
import regelmarkt_aufbereiten as market

def load(p):return json.loads(p.read_text(encoding='utf-8'))
def main():
 catalogs=[load(core.WEB/'lib'/f) for f in ['zusatz-regelleistung.json','zusatz-regelmarkt.json']]
 ids=set();points=0
 for entry in sum(catalogs,[]):
  assert entry['id'] not in ids;ids.add(entry['id']);doc=load(core.WEB/'public'/entry['blobPath'])
  assert doc['unit']==entry['unit'] and doc['sourceUrl'] and doc['data']
  for key,v in doc['data'].items():
   t=datetime.fromisoformat(key.replace('Z','+00:00'))
   assert core.inside(t) and t.second==0 and math.isfinite(v),(entry['id'],key)
  points+=len(doc['data'])
 # Recalculate a complete minute directly from each original seconds archive.
 for name,key in [('SRL_Soll_20251001_20251031.csv.zip','rl-srl-soll-minute'),('Frequenz_20251001_20251031.csv.zip','rl-frequenz-minute')]:
  doc=load(core.LOCAL/(key+'.json'));vals=[]
  with zipfile.ZipFile(core.CACHE/name) as z,z.open(z.namelist()[0]) as stream:
   for row in csv.reader(io.TextIOWrapper(stream,encoding='utf-8-sig'),delimiter=';'):
    if len(row)!=3 or row[0]=='DATE':continue
    if row[0]=='01.10.2025' and row[1].startswith('00:00:'):vals.append(float(row[2].replace(',','.')))
    elif vals:break
  assert len(vals)==60
  assert abs(doc['data']['2025-09-30T22:00:00Z']-sum(vals)/60)<1e-8
  assert len(doc['data'])==189480
  assert all(57<=doc['sampleCountPerMinute'][t]<=60 for t in doc['data'])
  # Both copies of the repeated German DST hour must be present in UTC.
  for hour in ['00','01']:
   assert f'2025-10-26T{hour}:30:00Z' in doc['data']
 # Missing NRV markers must remain missing rather than zero.
 c=next(c for r in load(core.CACHE/'configs.json') for c in r.get('configs',[]) if c['Settings']['ProduktId']==55)
 raw=core.csv_export(c,2026,10,False);doc=load(core.LOCAL/'rl-20-55-deutschland.json');missing=0
 for r in csv.DictReader(io.StringIO(raw.decode('utf-8-sig')),delimiter=';'):
  t=datetime.strptime(r['Datum']+' '+r['von'],'%d.%m.%Y %H:%M').replace(tzinfo=timezone.utc)
  if core.inside(t) and core.number(r['Deutschland']) is None:assert core.iso(t) not in doc['data'];missing+=1
 assert missing>0
 # Published Germany totals remain consistent with the four German control areas.
 for direction in ['positiv','negativ']:
  total=load(core.LOCAL/f'rl-20-2-deutschland-{direction}.json')['data']
  parts=[load(core.LOCAL/f'rl-20-2-{zone}-{direction}.json')['data'] for zone in ['50hertz','amprion','tennet-tso','transnetbw']]
  for t,v in total.items():
   if all(t in p for p in parts):assert abs(v-sum(p[t] for p in parts))<=0.0031
 # Product indices on the 25-hour DST day use elapsed UTC quarter-hours.
 a=market.blocks(dict(DATE_FROM=datetime(2025,10,26),PRODUCT='POS_009'))[0][0]
 b=market.blocks(dict(DATE_FROM=datetime(2025,10,26),PRODUCT='POS_013'))[0][0]
 assert (b-a).total_seconds()==3600 and a.hour==0 and b.hour==1
 # A 4-hour FCR/capacity product spans five physical hours during autumn DST.
 assert len(market.blocks(dict(DATE_FROM=datetime(2025,10,26),PRODUCT='POS_00_04')))==20
 assert market.blocks(dict(DELIVERY_DATE=datetime(2026,10,1).date(),PRODUCT='NEG_001'))[0][0]==datetime(2026,9,30,22,tzinfo=timezone.utc)
 # Compare saved capacity result with a different typed reader of the source workbook.
 path=market.CACHE/'RESULT_OVERVIEW_CAPACITY_MARKET_aFRR_2026-10-01_2026-10-31.xlsx'
 wb=openpyxl.load_workbook(path,read_only=True,data_only=True);sheet=wb.worksheets[0];sheet.reset_dimensions()
 rows=iter(sheet.values);header=next(rows);row=next(dict(zip(header,r)) for r in rows if r[0]==datetime(2026,10,1) and r[3]=='POS_00_04')
 doc=load(core.LOCAL/'rm-afrr-capacity-results-pos-germany-allocated-volume-mw.json')
 assert doc['data']['2026-09-30T22:00:00Z']==row['GERMANY_ALLOCATED_VOLUME_[MW]'];wb.close()
 # Every energy bid archive must contribute actual rows, not just parse its header.
 report=load(core.ROOT/'daten/berichte/regelmarkt-import-report.json')
 energy=[r for r in report['files'] if 'ANONYM_ENERGY' in r['file']]
 assert len(energy)==12 and all(r['rowsInWindows']>0 for r in energy)
 # Signed official daily summary values are copied unchanged (NEG extrema follow merit order).
 daily=load(market.CACHE/'energy-summary-aFRR-2026-07-01.json')
 row=next(r for r in daily if r['productName']=='NEG_001')
 doc=load(core.LOCAL/'rm-afrr-energy-summary-neg-maxenergyprice.json')
 assert doc['data']['2026-06-30T22:00:00Z']==row['maxEnergyPrice']
 for f in ['regelleistung-import-report.json','regelmarkt-import-report.json']:
  report=load(core.ROOT/'daten/berichte'/f);errors=[r for r in report.get('products',report.get('files',[])) if 'error' in r]
  assert not errors,errors
 print(f'{len(ids)} neue Reihen, {points:,} Werte geprüft; Rohdaten-Mittelwerte, NRV-Lücken und Zeitumstellung stimmen.')
if __name__=='__main__':main()
