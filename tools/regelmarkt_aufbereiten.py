"""Read official regelleistung.net monthly workbooks without modifying them."""
from __future__ import annotations
from collections import defaultdict, Counter
from datetime import date,datetime,timedelta,timezone
from functools import lru_cache
from concurrent.futures import ThreadPoolExecutor
import argparse,calendar,gzip,hashlib,io,json,math,re,urllib.parse,zipfile,warnings
import openpyxl
from python_calamine import CalamineWorkbook
import regelleistung_aufbereiten as core

BASE='https://www.regelleistung.net/apps/crds/api/v2/tenders'
CACHE=core.CACHE/'market';CACHE.mkdir(exist_ok=True)
DATA=defaultdict(dict);META={};REPORT=[];BIDS={}
def get(url,path,download):
 if path.exists():return path.read_bytes()
 if not download:raise FileNotFoundError(path)
 raw=core.request(url);path.write_bytes(raw);return raw
def files(month,download):
 y,m=month;last=calendar.monthrange(y,m)[1]
 params=dict(from_=f'{y}-{m:02}-01',to=f'{y}-{m:02}-{last}',pageSize=1000)
 params['from']=params.pop('from_')
 raw=get(BASE+'/files?'+urllib.parse.urlencode(params),CACHE/f'files-{y}-{m:02}.json',download)
 return [f for f in json.loads(raw) if f['dateRangeType']=='MONTH']
def archive(f,download):
 name=f['fileName'];url=BASE+'/files/'+urllib.parse.quote(name)
 raw=get(url,CACHE/name,download)
 return f,raw,dict(file=name,url=url,bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest())
def blocks(row):
 return cached_blocks(row.get('DATE_FROM') or row.get('DELIVERY_DATE'),row.get('PRODUCT') or row.get('PRODUCT_NAME'))
@lru_cache(maxsize=100000)
def cached_blocks(d,prod):
 if isinstance(d,date) and not isinstance(d,datetime):d=datetime.combine(d,datetime.min.time())
 if not isinstance(d,datetime) or not prod:return []
 parts=prod.split('_');direction=parts[0]
 midnight=d.replace(hour=0,minute=0,second=0,microsecond=0,tzinfo=core.TZ).astimezone(timezone.utc)
 tomorrow=(d+timedelta(days=1)).replace(hour=0,minute=0,second=0,microsecond=0,tzinfo=core.TZ).astimezone(timezone.utc)
 if len(parts)==2 and parts[1].isdigit():
  a=midnight+timedelta(minutes=15*(int(parts[1])-1));b=a+timedelta(minutes=15);resolution=900
 elif len(parts)==3 and parts[1].isdigit() and parts[2].isdigit():
  a=(d+timedelta(hours=int(parts[1]))).replace(tzinfo=core.TZ).astimezone(timezone.utc)
  b=(d+timedelta(hours=int(parts[2]))).replace(tzinfo=core.TZ).astimezone(timezone.utc);resolution=int((b-a).total_seconds())
 else:raise ValueError('Unrecognized product '+prod)
 if not midnight<=a<b<=tomorrow:raise ValueError('Invalid product time '+prod)
 return [(t,direction,resolution) for t in (a+timedelta(minutes=15*i) for i in range(int((b-a).total_seconds())//900)) if core.inside(t)]
def unit(col):
 if 'EUR/MWh' in col:return 'EUR/MWh'
 if '(EUR/MW)/h' in col:return 'EUR/MW/h'
 if 'EUR/MW' in col:return 'EUR/MW'
 if 'MW' in col:return 'MW'
 return 'Anzahl'
def store(key,label,u,t,v,resolution,source):
 if isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v):return
 k=core.iso(t)
 if k in DATA[key] and DATA[key][k]!=v:raise ValueError('Conflicting market duplicate '+key+' '+k)
 DATA[key][k]=v
 if key not in META:META[key]=dict(label=label,unit=u,resolutions=set(),sources=set())
 META[key]['resolutions'].add(resolution);META[key]['sources'].add(source)
def parse(f,raw):
 warnings.filterwarnings('ignore',message='Workbook contains no default style')
 if f['fileName'].endswith('.zip'):
  outer=zipfile.ZipFile(io.BytesIO(raw));inputs=[(n,outer.read(n)) for n in outer.namelist() if n.endswith('.xlsx')]
 else:inputs=[(f['fileName'],raw)]
 n=0;selected=0
 for name,body in inputs:
  book=CalamineWorkbook.from_filelike(io.BytesIO(body))
  for sheetname in book.sheet_names:
   rows=iter(book.get_sheet_by_name(sheetname).to_python());header=next(rows,None)
   if not header:continue
   for values in rows:
    n+=1;row=dict(zip(header,values));times=blocks(row)
    if not times:continue
    selected+=1
    product=f['productType'];market=f['market'];kind=f['fileType'];base='rm-'+core.slug(product+'-'+market+'-'+kind)
    if kind=='ANONYMOUS_LIST_OF_BIDS':
     country=str(row.get('COUNTRY') or row.get('CONTROL_BLOCK') or 'Kooperation')
     if row.get('ENERGY_PRICE_PAYMENT_DIRECTION'):country+=' / '+row['ENERGY_PRICE_PAYMENT_DIRECTION']
     # Aggregate each raw bid once per product, then expand the result in time.
     bidkey=(base,str(row.get('DATE_FROM') or row.get('DELIVERY_DATE')),row.get('PRODUCT'),country)
     if bidkey not in BIDS:BIDS[bidkey]=dict(times=times,product=product,market=market,country=country,source=f['fileName'],n=0,sums=defaultdict(float),prices={})
     bucket=BIDS[bidkey];bucket['n']+=1
     for col,v in row.items():
      if not isinstance(v,(int,float)) or not math.isfinite(v):continue
      if 'CAPACITY' in col and 'PRICE' not in col:bucket['sums'][col]+=v
      elif 'PRICE' in col:
       weight=row.get('ALLOCATED_CAPACITY_[MW]')
       if weight is None:weight=row.get('OFFERED_CAPACITY_[MW]')
       stats=bucket['prices'].setdefault(col,[0.,0.,v,v]);stats[2]=min(stats[2],v);stats[3]=max(stats[3],v)
       if isinstance(weight,(int,float)) and weight>0:stats[0]+=v*weight;stats[1]+=weight
     continue
    qualifier=''
    if row.get('ROUND') is not None:qualifier+=' Runde '+str(int(row['ROUND']))
    for col in ['PROCURING_COUNTRY','SELLING_COUNTRY','CONTROL_BLOCK','COUNTRY']:
     if row.get(col) is not None:qualifier+=' '+col+' '+str(row[col])
    for t,direction,resolution in times:
     for col,v in row.items():
      if '[' not in str(col):continue
      key=base+'-'+core.slug(direction+' '+col+qualifier)
      label=product+' '+market+' · '+kind+' · '+direction+' · '+col+qualifier
      store(key,label,unit(col),t,v,resolution,f['fileName'])
  book.close()
 return n,selected
def main():
 p=argparse.ArgumentParser();p.add_argument('--download',action='store_true');p.add_argument('--reuse-bids',action='store_true');p.add_argument('--repair-energy-bids',action='store_true');args=p.parse_args()
 oldcatalog=json.loads((core.WEB/'lib/zusatz-regelmarkt.json').read_text(encoding='utf-8')) if (core.WEB/'lib/zusatz-regelmarkt.json').exists() else []
 reused=[];reusedinfo={};oldbidgroups=0
 if args.reuse_bids:
  reused=[e for e in oldcatalog if 'anonymous-list-of-bids' in e['id'] and not (args.repair_energy_bids and '-energy-' in e['id'])]
  oldinfo=json.loads((core.WEB/'lib/regelmarkt-info.json').read_text(encoding='utf-8'));reusedinfo={e['blobPath']:oldinfo[e['blobPath']] for e in reused}
  oldreport=json.loads((core.ROOT/'daten/berichte/regelmarkt-import-report.json').read_text(encoding='utf-8'));oldbidgroups=oldreport['publishedBidGroups']
  REPORT.extend(r for r in oldreport['files'] if 'RESULT_LIST_ANONYM' in r['file'] and not (args.repair_energy_bids and '_ENERGY_' in r['file']))
 allfiles=[]
 for month in core.MONTHS:allfiles.extend(f for f in files(month,args.download) if not args.reuse_bids or f['fileType']!='ANONYMOUS_LIST_OF_BIDS' or (args.repair_energy_bids and f['market']=='ENERGY'))
 with ThreadPoolExecutor(4) as pool:
  futures=[pool.submit(archive,f,args.download) for f in allfiles]
  for f,future in zip(allfiles,futures):
   try:
    f,raw,report=future.result();n,selected=parse(f,raw);report.update(rows=n,rowsInWindows=selected);REPORT.append(report)
    print(f['fileName'],n,'rows',flush=True)
   except Exception as e:REPORT.append(dict(file=f['fileName'],error=str(e)));print('ERROR',REPORT[-1],flush=True)
 for bidkey,b in BIDS.items():
  base=bidkey[0];metrics={'Gebote veröffentlicht':(b['n'],'Anzahl')}
  for col,v in b['sums'].items():metrics[col]=(v,unit(col))
  for col,(weighted,total,minimum,maximum) in b['prices'].items():
   metrics[col+' Minimum']=(minimum,unit(col));metrics[col+' Maximum']=(maximum,unit(col))
   if total>0:metrics[col+' mengengewichtet']=(weighted/total,unit(col))
  for t,direction,resolution in b['times']:
   for col,(v,u) in metrics.items():
    key=base+'-'+core.slug(direction+' '+b['country']+' '+col)
    store(key,b['product']+' '+b['market']+' · veröffentlichte Gebote · '+direction+' · '+b['country']+' · '+col,u,t,v,resolution,b['source'])
 # Public daily summaries complement missing energy overview monthly archives.
 days=set()
 for a,b in core.WINDOWS:
  d=a.astimezone(core.TZ).date();last=(b-timedelta(seconds=1)).astimezone(core.TZ).date()
  while d<=last:days.add(d);d+=timedelta(days=1)
 def daily(job):
  d,product=job;url=BASE.removesuffix('/tenders')+'/energy-market-summaries?'+urllib.parse.urlencode(dict(deliveryDate=d.isoformat(),productType=product))
  raw=get(url,CACHE/f'energy-summary-{product}-{d}.json',args.download)
  return d,product,json.loads(raw),dict(file=f'energy-summary-{product}-{d}.json',url=url,bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest())
 with ThreadPoolExecutor(4) as pool:
  futures=[pool.submit(daily,(d,product)) for d in sorted(days) for product in ['aFRR','mFRR']]
  for future in futures:
   try:
    d,product,rows,report=future.result();report['rows']=len(rows);REPORT.append(report)
    for row in rows:
     for t,direction,resolution in blocks(dict(DATE_FROM=d,PRODUCT=row.get('productName'))):
      for field in ['demand','offeredCapacity','minEnergyPrice','meanEnergyPrice','maxEnergyPrice']:
       key='rm-'+core.slug(product+'-energy-summary-'+direction+'-'+field)
       store(key,product+' ENERGY · Tagesübersicht · '+direction+' · '+field,'EUR/MWh' if 'Price' in field else 'MW',t,row.get(field),resolution,report['file'])
   except Exception as e:REPORT.append(dict(file='energy-summary',error=str(e)));print('ERROR',REPORT[-1],flush=True)
 catalog=list(reused);info=dict(reusedinfo)
 for key,values in DATA.items():
  meta=META[key];description=meta['label']+'. Offizielles Monatsarchiv von regelleistung.net. Produktintervalle in Europe/Berlin; Ausgabe in UTC. Werte gelten konstant innerhalb des Produktintervalls (Viertelstundenraster); keine Interpolation über Lücken. Angebotspreise sind keine Aktivierungspreise. Gebotskennzahlen beziehen sich ausschließlich auf die veröffentlichten Gebote.'
  url='https://www.regelleistung.net/apps/datacenter/tenders/'
  core.dump(core.LOCAL/(key+'.json'),dict(title=meta['label'],unit=meta['unit'],data=dict(sorted(values.items())),source='Deutsche Übertragungsnetzbetreiber · regelleistung.net',sourceUrl=url,description=description,nativeResolutionSeconds=sorted(meta['resolutions']),resolutionSeconds=900,sourceFiles=sorted(meta['sources'])))
  catalog.append(dict(id=key,label=meta['label'],shortLabel=meta['label'],unit=meta['unit'],zone='DE_LU',category='markt',group='Regelenergie · Ausschreibungen und Gebote',blobPath='lokal/'+key+'.json'))
  info['lokal/'+key+'.json']=dict(description=description,source='regelleistung.net',sourceUrl=url)
 core.dump(core.WEB/'lib/zusatz-regelmarkt.json',catalog);core.dump(core.WEB/'lib/regelmarkt-info.json',info)
 retained={e['blobPath'] for e in catalog}
 for entry in oldcatalog:
  if entry['blobPath'] not in retained and entry['blobPath'].startswith('lokal/rm-'):(core.WEB/'public'/entry['blobPath']).unlink(missing_ok=True)
 core.dump(core.ROOT/'daten/berichte/regelmarkt-import-report.json',dict(files=REPORT,series=len(catalog),values=sum(len(json.loads((core.WEB/'public'/e['blobPath']).read_text(encoding='utf-8'))['data']) for e in catalog),publishedBidGroups=len(BIDS)+oldbidgroups))
 print(len(catalog),'market series',flush=True)
 if any('error' in r for r in REPORT):raise SystemExit('Import incomplete; see regelmarkt-import-report.json')
if __name__=='__main__':main()
