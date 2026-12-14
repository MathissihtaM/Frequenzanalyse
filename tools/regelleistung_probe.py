from projektpfade import ROOT as PROJECT_ROOT
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import urllib.request,urllib.parse,re,json,base64,gzip
ROOT=PROJECT_ROOT
CACHE=ROOT/'.comparison-cache/regelleistung';CACHE.mkdir(parents=True,exist_ok=True)
PAGES=['Ausgleichsenergiepreis/reBAP','Ausgleichsenergiepreis/AEP-Module','Ausgleichsenergiepreis/Finanzielle-Wirkung-der-AEP-Module','Ausgleichsenergiepreis/AEP-Schätzer','Ausgleichsenergiepreis/Index-Ausgleichsenergiepreis','Ausgleichsenergiepreis/Value-of-Avoided-Activation-VoAA','NRV-und-RZ-Saldo/NRV-Saldo-Minute','NRV-und-RZ-Saldo/NRV-Saldo-Ampel','NRV-und-RZ-Saldo/NRV-Saldo-viertelstündlich','NRV-und-RZ-Saldo/RZ-Saldo','Daten-Regelreserve/Aktivierte-Regelleistung','Daten-Regelreserve/Optimierte-Regelleistung','Daten-Regelreserve/Difference-ungewollter-Austausch','Daten-Regelreserve/Sondermaßnahmen-zum-Bilanzausgleich','Daten-Regelreserve/Sekündliche-Daten','Daten-Regelreserve/MOL-Abweichungen','Altdaten-Archiv/IGCC-Datenpunkte']
def get(path):
 url='https://www.netztransparenz.de/de-de/Regelenergie/'+urllib.parse.quote(path,safe='/')
 try:
  raw=urllib.request.urlopen(url,timeout=60).read();(CACHE/(path.split('/')[-1]+'.html')).write_bytes(raw)
  configs=[json.loads(c) for c in re.findall(r'const downloadHandlerConfig = (\{[^\r\n]+\});',raw.decode())]
  return dict(page=path,url=url,configs=configs)
 except Exception as e:return dict(page=path,url=url,error=str(e))
if __name__=='__main__':
 import sys
 if '--prefetch-daily' in sys.argv:
  import regelleistung_aufbereiten as core
  from datetime import timedelta
  days=set();target=CACHE/'market';target.mkdir(exist_ok=True)
  for a,b in core.WINDOWS:
   d=a.astimezone(core.TZ).date();last=(b-timedelta(seconds=1)).astimezone(core.TZ).date()
   while d<=last:days.add(d);d+=timedelta(days=1)
  def fetch_daily(job):
   d,product=job;p=target/f'energy-summary-{product}-{d}.json'
   try:
    if not p.exists():p.write_bytes(urllib.request.urlopen('https://www.regelleistung.net/apps/crds/api/v2/energy-market-summaries?'+urllib.parse.urlencode(dict(deliveryDate=d.isoformat(),productType=product)),timeout=60).read())
    return len(json.loads(p.read_bytes()))
   except Exception as e:print(d,product,str(e),flush=True);return 0
  with ThreadPoolExecutor(4) as pool:counts=list(pool.map(fetch_daily,[(d,p) for d in sorted(days) for p in ['aFRR','mFRR']]))
  print('Daily summaries',len(counts),'nonempty',sum(n>0 for n in counts),'rows',sum(counts));sys.exit()
 if '--daily-sample' in sys.argv:
  u='https://www.regelleistung.net/apps/crds/api/v2/energy-market-summaries?deliveryDate=2026-07-01&productType=aFRR'
  raw=urllib.request.urlopen(u,timeout=60).read();(CACHE/'daily-sample.json').write_bytes(raw);print(raw[:2500]);sys.exit()
 if '--tender-samples' in sys.argv:
  base='https://www.regelleistung.net/apps/crds/api/v2'
  urls=['/tenders?from=2026-10-01&to=2026-10-01&pageSize=1000','/tenders/results/aggregated?deliveryDate=2026-10-01&productType=aFRR&market=CAPACITY&exportFormat=csv','/tenders/demands?deliveryDate=2026-10-01&productType=aFRR&market=CAPACITY&exportFormat=csv','/tenders/results/anonymous?deliveryDate=2026-10-01&productType=aFRR&market=CAPACITY&exportFormat=csv']
  for i,u in enumerate(urls):
   try:
    raw=urllib.request.urlopen(base+u,timeout=60).read();(CACHE/f'tender-sample-{i}').write_bytes(raw);print(i,raw[:4500])
   except Exception as e:print(i,str(e))
  sys.exit()
 if '--market-samples' in sys.argv:
  base='https://www.regelleistung.net/apps/crds/api/v2'
  tenders=json.loads((CACHE/'tender-sample-0').read_text())
  cap=next(t for t in tenders if t['productType']=='aFRR' and t['market']=='CAPACITY')
  urls=['/market-summary?deliveryDate=2026-10-01&productType=aFRR','/tenders/'+cap['tenderId']+'/demands','/tenders/'+cap['tenderId']+'/aggregated-product-results','/tenders/'+cap['tenderId']+'/bid-results?pageSize=10000','/tenders/files?from=2026-10-01&to=2026-10-31&pageSize=1000','/tenders/results/aggregated?deliveryDate=2026-10-01&productType=aFRR&market=CAPACITY&exportFormat=CSV']
  for i,u in enumerate(urls):
   try:
    raw=urllib.request.urlopen(base+u,timeout=60).read();(CACHE/f'market-sample-{i}').write_bytes(raw);print(i,raw[:4000])
   except urllib.error.HTTPError as e:print(i,str(e),e.read()[:1000])
  sys.exit()
 if '--xlsx-samples' in sys.argv:
  files=json.loads((CACHE/'market-sample-4').read_text())
  for kind in ['DEMANDS','RESULTS','MAXIMUM_EXCHANGE_LIMIT','ANONYMOUS_LIST_OF_BIDS']:
   f=next(f for f in files if f['fileType']==kind and f['productType']=='aFRR' and f['market']=='CAPACITY')
   p=CACHE/f['fileName']
   if not p.exists():p.write_bytes(urllib.request.urlopen('https://www.regelleistung.net/apps/crds/api/v2/tenders/files/'+f['fileName'],timeout=120).read())
   print(p.name,p.stat().st_size)
  sys.exit()
 if '--extra-samples' in sys.argv:
  configs=json.loads((CACHE/'configs.json').read_text(encoding='utf-8'))
  for r in configs:
   for c in r.get('configs',[]):
    if c['Settings']['DataType']!=10:continue
    payload=dict(LocalFrom='2026-10-01',LocalTo='2026-10-02',ResultTimeZone='utc',Settings=c['Settings'])
    url='https://www.netztransparenz.de'+c['CsvDownloadApiRoute']+'?'+urllib.parse.urlencode(dict(request=base64.b64encode(json.dumps(payload).encode()).decode()))
    raw=urllib.request.urlopen(url,timeout=60).read();(CACHE/'ampel-sample.csv').write_bytes(raw);print(raw[:2500])
  p=(CACHE/'IGCC-Datenpunkte.html').read_text(encoding='utf-8');print('\n'.join(re.findall(r'href="([^"]+)"',p)[-40:]))
  sys.exit()
 if '--samples' in sys.argv:
  configs=json.loads((CACHE/'configs.json').read_text(encoding='utf-8'))
  def sample(item):
   url,c=item;s=c['Settings'];key=str(s['ProduktId'])+'-'+str(s['NrvDirection']);p=CACHE/(key+'-sample.csv.gz')
   try:
    if p.exists():raw=gzip.decompress(p.read_bytes())
    else:
     payload=dict(LocalFrom='2026-10-01',LocalTo='2026-10-02',ResultTimeZone='utc',Settings=s)
     u='https://www.netztransparenz.de'+c['CsvDownloadApiRoute']+'?'+urllib.parse.urlencode(dict(request=base64.b64encode(json.dumps(payload).encode()).decode()))
     raw=urllib.request.urlopen(u,timeout=90).read();p.write_bytes(gzip.compress(raw,mtime=0))
    return key+' '+s['Title']+' '+repr(raw.decode('utf-8-sig').splitlines()[:3])
   except Exception as e:return key+' '+str(e)
  jobs=[(r['url'],c) for r in configs for c in r.get('configs',[]) if c['Settings'].get('DiagramType') not in ['scatter','histogram','pie','column stacked']]
  with ThreadPoolExecutor(4) as pool:
   for r in pool.map(sample,jobs):print(r,flush=True)
  p=(CACHE/'tenders.html').read_text(encoding='utf-8');src=re.search(r'type="module" crossorigin src="([^"]+)"',p)[1]
  raw=urllib.request.urlopen('https://www.regelleistung.net'+src,timeout=60).read();(CACHE/'tenders.js').write_bytes(raw)
  sys.exit()
 with ThreadPoolExecutor(4) as pool:
  results=list(pool.map(get,PAGES))
 (CACHE/'configs.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
 for r in results:print(json.dumps(r,ensure_ascii=True),flush=True)
 u='https://www.regelleistung.net/apps/datacenter/tenders/'
 p=urllib.request.urlopen(u,timeout=60).read().decode();(CACHE/'tenders.html').write_text(p,encoding='utf-8');print(p[-7000:])
