"""Discover public ENTSO-E platform API definitions; never persist credentials."""
from projektpfade import ROOT as PROJECT_ROOT
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json,re,urllib.request,urllib.error,urllib.parse,gzip,sys
import xml.etree.ElementTree as ET
ROOT=PROJECT_ROOT
CACHE=ROOT/'.comparison-cache/entsoe-platforms';CACHE.mkdir(parents=True,exist_ok=True)
URLS={
 'fallback-example.xml':'https://gitlab.entsoe.eu/transparency/xml-examples/-/raw/main/Outages/Fall-backs%20%5BIFs%20IN%207.2%2C%20mFRR%203.11%2C%20aFRR%203.10%5D.xml',
 'elastic-example.xml':'https://gitlab.entsoe.eu/transparency/xml-examples/-/raw/main/Balancing/Elastic%20Demands%20%5BIF%20mFRR%203.4%5D%20-%20XSD7%3A2.xml',
 'r-balancing.R':'https://raw.githubusercontent.com/krose/entsoeapi/main/R/en_balancing.R',
 'r-outages.R':'https://raw.githubusercontent.com/krose/entsoeapi/main/R/en_outages.R',
 'r-constants.R':'https://raw.githubusercontent.com/krose/entsoeapi/main/R/constants.R',
 'r-repo-tree.json':'https://api.github.com/repos/krose/entsoeapi/git/trees/main?recursive=1',
 'postman.html':'https://documenter.getpostman.com/view/7009892/2s93JtP3F6',
 'api-guide.html':'https://transparency.entsoe.eu/content/static_content/Static%20content/web%20api/Guide.html',
 'entsoe-client.py':'https://raw.githubusercontent.com/EnergieID/entsoe-py/master/entsoe/entsoe.py',
 'entsoe-mappings.py':'https://raw.githubusercontent.com/EnergieID/entsoe-py/master/entsoe/mappings.py',
 'platform-guide.pdf':'https://eepublicdownloads.entsoe.eu/clean-documents/EDI/Library/Central_Transparency_Platform___IG_for_European_Platforms_v1.0.pdf',
}
def get(item):
 name,url=item;p=CACHE/name
 try:
  if not p.exists():
   with urllib.request.urlopen(url,timeout=60) as r:p.write_bytes(r.read())
  return dict(file=name,bytes=p.stat().st_size)
 except Exception:return dict(file=name,error='Public documentation unavailable')
if __name__=='__main__':
 if '--api' in sys.argv:
  import kontinentaleuropa_abrufen as ce
  token=ce.token();areas=ce.mappings();jobs=[]
  for zone in ['DE','DE_LU','DE_AMPRION']:
   for proc in ['A63','A51','A60','A61']:
    jobs.append((zone+'-net-'+proc,dict(documentType='B17',processType=proc,Acquiring_Domain=areas[zone],Connecting_Domain=areas[zone])))
  for zone,eic in [('IGCC','10Y1001C--00119X'),('PICASSO','10Y1001C--00090V'),('MARI','10Y1001C--00085O')]:
   proc={'IGCC':'A63','PICASSO':'A51','MARI':'A60'}[zone]
   jobs.append((zone+'-region',dict(documentType='B17',processType=proc,Acquiring_Domain=eic,Connecting_Domain=eic)))
  for zone in ['DE','DE_LU','DE_AMPRION']:
   for biz in ['A96','A97']:
    jobs.append((zone+'-price-'+biz,dict(documentType='A84',processType='A67',businessType=biz,controlArea_Domain=areas[zone],Standard_MarketProduct='A01')))
  jobs.append(('DE-elastic',dict(documentType='A37',processType='A47',businessType='B75',Acquiring_Domain=areas['DE'])))
  jobs.append(('DE-fallback',dict(documentType='A53',processType='A51',businessType='A53',biddingZone_Domain=areas['DE'])))
  if '--followup' in sys.argv:
   jobs=[]
   for zone in ['DE_50HZ','DE_AMPRION','DE_TENNET','DE_TRANSNET','DE_AMP_LU','AT','CZ']:
    jobs.append((zone+'-net-A63-v2',dict(documentType='B17',processType='A63',Acquiring_Domain=areas[zone],Connecting_Domain=areas[zone])))
   for proc in ['A63','A51','A60','A61']:
    jobs.append(('all-net-'+proc,dict(documentType='B17',processType=proc)))
   for proc,biz in [('A67','A96'),('A60','A97'),('A61','A97')]:
    jobs.append(('DE_50HZ-price-'+proc,dict(documentType='A84',processType=proc,businessType=biz,controlArea_Domain=areas['DE_50HZ'],Standard_MarketProduct='A01')))
   jobs.append(('all-price',dict(documentType='A84',processType='A67',businessType='A96',Standard_MarketProduct='A01')))
  if '--ranges' in sys.argv:
   jobs=[]
   for proc in ['A63','A51','A60','A61']:
    jobs.append(('DE50-month-'+proc,dict(documentType='B17',processType=proc,controlArea_Domain=areas['DE_50HZ'])))
   for proc,biz in [('A60','A97'),('A61','A97')]:jobs.append(('DE50-month-price-'+proc,dict(documentType='A84',processType=proc,businessType=biz,controlArea_Domain=areas['DE_50HZ'],Standard_MarketProduct='A01')))
   jobs.append(('DE50-month-elastic',dict(documentType='A37',processType='A47',businessType='B75',Acquiring_Domain=areas['DE_50HZ'])))
   jobs.append(('DE50-month-fallback',dict(documentType='A53',processType='A51',businessType='A53',biddingZone_Domain=areas['DE_50HZ'])))
  if '--high-month' in sys.argv:jobs=[('DE50-high-month-price',dict(documentType='A84',processType='A67',businessType='A96',controlArea_Domain=areas['DE_50HZ'],Standard_MarketProduct='A01'))]
  if '--local-month' in sys.argv:jobs=[('DE50-local-month-price',dict(documentType='A84',processType='A68',businessType='A96',controlArea_Domain=areas['DE_50HZ'],Standard_MarketProduct='A01'))]
  if '--amprion' in sys.argv:
   jobs=[]
   for zone in ['DE_AMPRION','DE_AMP_LU','DE_TENNET','DE_TRANSNET']:
    for doc,proc in [('A84','A67'),('B17','A51')]:
     params=dict(documentType=doc,processType=proc,controlArea_Domain=areas[zone])
     if doc=='A84':params.update(businessType='A96',Standard_MarketProduct='A01')
     jobs.append((zone+'-correct-'+doc,params))
  if '--borders' in sys.argv:
   jobs=[]
   for proc in ['A63','A51','A60','A61']:
    jobs.append(('border-area-'+proc,dict(documentType='A30',processType=proc,controlArea_Domain=areas['DE_50HZ'])))
    jobs.append(('border-same-'+proc,dict(documentType='A30',processType=proc,Acquiring_Domain=areas['DE_50HZ'],Connecting_Domain=areas['DE_50HZ'])))
   jobs.append(('capacity-area',dict(documentType='A31',processType='A51',businessType='A26',controlArea_Domain=areas['DE_50HZ'])))
  if '--bad-hour' in sys.argv:jobs=[('DE50-oct18-hour-volume',dict(documentType='B17',processType='A51',controlArea_Domain=areas['DE_50HZ']))]
  def api(job):
   name,params=job;p=CACHE/(name+'.xml.gz');params.update(periodStart='202609160000',periodEnd='202609160100')
   if '--ranges' in sys.argv or '--high-month' in sys.argv or '--local-month' in sys.argv:params.update(periodStart='202607010000',periodEnd='202607310000')
   if '--bad-hour' in sys.argv:params.update(periodStart='202610180000',periodEnd='202610180100')
   try:
    if p.exists():raw=gzip.decompress(p.read_bytes())
    else:
     url='https://web-api.tp.entsoe.eu/api?'+urllib.parse.urlencode(dict(params,securityToken=token))
     try:
      with urllib.request.urlopen(url,timeout=25) as r:raw=r.read()
     except urllib.error.HTTPError as e:raw=e.read()
     raw=raw.replace(token.encode(),b'[REDACTED]');p.write_bytes(gzip.compress(raw,mtime=0))
    docs=ce.xml_documents(raw);root=ET.fromstring(docs[0])
    for n in root.iter():n.tag=n.tag.split('}')[-1]
    ts=root.find('TimeSeries')
    return dict(name=name,bytes=len(raw),root=root.tag,series=len(root.findall('TimeSeries')),period=[root.findtext('period.timeInterval/start'),root.findtext('period.timeInterval/end')],periodsEnd=sorted({n.text for n in root.findall('.//Period/timeInterval/end')})[-2:],points=len(root.findall('.//Point')),reasons=[n.text for n in root.findall('.//Reason/text')],metadata=ET.tostring(ts,encoding='unicode')[:3500] if ts is not None else None)
   except Exception as e:return dict(name=name,error=type(e).__name__)
  with ThreadPoolExecutor(4) as pool:
   results=[]
   for result in pool.map(api,jobs):results.append(result);print(json.dumps(result,ensure_ascii=True),flush=True)
  (CACHE/'api-probes.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
  sys.exit()
 with ThreadPoolExecutor(4) as pool:
  for result in pool.map(get,URLS.items()):print(json.dumps(result),flush=True)
