"""Official public balancing exports for all configured measurement windows.

Run --download once; subsequent processing uses the compressed raw cache.
Second archives are streamed into UTC minute means (>=57 distinct seconds).
"""
from __future__ import annotations
from projektpfade import ROOT as PROJECT_ROOT
from pathlib import Path
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict, Counter
import argparse, base64, csv, gzip, hashlib, io, json, math, re, urllib.parse, urllib.request, zipfile
from html.parser import HTMLParser
from http.cookiejar import CookieJar

ROOT=PROJECT_ROOT
WEB=ROOT/'editor/web'; LOCAL=WEB/'public/lokal'
CACHE=ROOT/'.comparison-cache/regelleistung'; CACHE.mkdir(parents=True,exist_ok=True)
TZ=ZoneInfo('Europe/Berlin')
WINDOWS=[tuple(datetime.fromisoformat(t.replace('Z','+00:00')) for t in pair) for pair in re.findall(r'start: Date.parse\("([^"]+)"\), end: Date.parse\("([^"]+)"\)',(WEB/'lib/measurement-runs.ts').read_text(encoding='utf-8'))]
MONTHS=sorted({(d.year,d.month) for a,b in WINDOWS for d in [a.astimezone(TZ),(b-timedelta(seconds=1)).astimezone(TZ)]})
CATALOG=[]; INFO={}; REPORT=[]
def dump(path,obj):
 path.parent.mkdir(parents=True,exist_ok=True)
 path.write_text(json.dumps(obj,ensure_ascii=False,allow_nan=False,indent=2 if path.parent!=LOCAL else None,separators=None if path.parent!=LOCAL else (',',':'))+'\n',encoding='utf-8')
def inside(t):return any(a<=t<b for a,b in WINDOWS)
def iso(t):return t.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
def number(s):
 s=s.strip()
 if s.upper().replace('.','') in ('','-','NA','N/A','NAN','NE'):return None
 try:v=float(s.replace('.','').replace(',','.'))
 except ValueError:return None
 return v if math.isfinite(v) else None
def slug(s):
 for a,b in [('ä','ae'),('ö','oe'),('ü','ue'),('ß','ss')]:s=s.replace(a,b)
 return re.sub('[^a-z0-9]+','-',s.lower()).strip('-')
def request(url):
 with urllib.request.urlopen(url,timeout=120) as r:return r.read()
def csv_export(c,y,m,download):
 s=c['Settings'];key=f"{s['DataType']}-{s['ProduktId']}-{s['NrvDirection']}-{y}-{m:02}"
 p=CACHE/(key+'.csv.gz')
 if p.exists():return gzip.decompress(p.read_bytes())
 if not download:raise FileNotFoundError(p.name)
 ny,nm=(y+1,1) if m==12 else (y,m+1)
 payload=dict(LocalFrom=f'{y}-{m:02}-01',LocalTo=f'{ny}-{nm:02}-01',ResultTimeZone='utc',Settings=s)
 u='https://www.netztransparenz.de'+c['CsvDownloadApiRoute']+'?'+urllib.parse.urlencode(dict(request=base64.b64encode(json.dumps(payload).encode()).decode()))
 raw=request(u)
 if b'<html' in raw[:500].lower():raise ValueError('HTML instead of CSV')
 p.write_bytes(gzip.compress(raw,mtime=0));return raw
def publish(key,label,unit,data,url,resolution=900,**meta):
 if not data:return
 description=label+'. Originale Exportwerte; fehlende oder unterdrückte Werte bleiben Lücken. Vorzeichen und Richtungsbeträge wie veröffentlicht. UTC am Intervallanfang.'
 if resolution==60 and meta.get('nativeResolutionSeconds')==1:description+=' Arithmetische 60-Sekunden-Mittel mit mindestens 57 unterschiedlichen Sekunden je Minute; keine Interpolation.'
 if 'Ampel · ' in label:description+=' Binärer Indikator: 1 = dieser veröffentlichte Ampelzustand, 0 = ein anderer veröffentlichter Zustand. Keine numerische Codierung der Farben.'
 if 'k*Delta f' in label:description+=' Veröffentlichter k·Δf-Datenpunkt; keine unabhängige Messung der tatsächlich erbrachten FCR.'
 document=dict(title=label,unit=unit,data=dict(sorted(data.items())),source='Deutsche Übertragungsnetzbetreiber · Netztransparenz / regelleistung.net',sourceUrl=url,description=description,resolutionSeconds=resolution,**meta)
 dump(LOCAL/(key+'.json'),document)
 CATALOG.append(dict(id=key,label=label,shortLabel=label,unit=unit,zone='DE_LU',category='markt',group='Regelenergie · '+('Sekundendaten als Minutenmittel' if meta.get('nativeResolutionSeconds')==1 else 'Betrieb, Abrechnung und Reserve'),blobPath='lokal/'+key+'.json'))
 INFO['lokal/'+key+'.json']=dict(description=description,source=document['source'],sourceUrl=url)
def intervals(item,download):
 r,c=item;s=c['Settings'];pid=s['ProduktId'];sid=f"{s['DataType']}-{pid}"; data=defaultdict(dict); counts=Counter();monthly=[];units=set()
 for y,m in MONTHS:
  raw=csv_export(c,y,m,download);reader=csv.DictReader(io.StringIO(raw.decode('utf-8-sig')),delimiter=';');fields=reader.fieldnames or []
  monthly.append(dict(month=f'{y}-{m:02}',sha256=hashlib.sha256(raw).hexdigest(),columns=fields))
  for row in reader:
   date=row.get('Datum') or row.get('Datum von');clock=row.get('von') or row.get('(Uhrzeit) von') or row.get('Uhrzeit von')
   if not date or not clock:continue
   if any(row[k]!='UTC' for k in row if k.startswith('Zeitzone')):raise ValueError('Expected UTC export')
   fmt='%Y-%m-%d' if '-' in date else '%d.%m.%Y'
   t=datetime.strptime(date+' '+clock,fmt+' %H:%M').replace(tzinfo=timezone.utc)
   if not inside(t):continue
   unit=(row.get('Einheit') or s['DataUnit']).strip();units.add(unit)
   for col in fields:
    if col in ['Datum','Datum von','Zeitzone','von','bis','Einheit','Status','(Uhrzeit) von','(Uhrzeit) bis','Zeitzone bis','Datum bis','Uhrzeit von','Uhrzeit bis','Zeitzone von','Abruf-ÜNB']:continue
    text=row.get(col) or ''
    if s['DataType']==10:
     if not text.strip():counts[col]+=1;continue
     data['Ampel · '+text][iso(t)]=1
     # One binary series per published state, rather than averaging category codes.
     data['_states'][iso(t)]=text
     continue
    val=number(text)
    if val is None:counts[col]+=1;continue
    k=iso(t)
    if k in data[col] and data[col][k]!=val:raise ValueError('Conflicting duplicate '+k)
    data[col][k]=val
 if s['DataType']==10:
  states=data.pop('_states',{})
  for col in data:data[col]={t:int(col=='Ampel · '+state) for t,state in states.items()}
 if len(units)>1:raise ValueError('Changing units '+repr(units))
 return r,c,data,counts,monthly,next(iter(units),s['DataUnit'].strip())
class Form(HTMLParser):
 def __init__(self):super().__init__();self.values={}
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='input' and a.get('name') and 'disabled' not in a and a.get('type') not in ['submit','button','image','file']:
   if a.get('type') in ['checkbox','radio'] and 'checked' not in a:return
   self.values[a['name']]=a.get('value','')
def seconds(r,c,download):
 pid=c['Settings']['ProduktId'];bins=defaultdict(dict);monthly=[]
 for y,m in MONTHS:
  raw=csv_export(c,y,m,download);rows=list(csv.reader(io.StringIO(raw.decode('utf-8-sig')),delimiter=';'))
  entries=[v for v in rows[1:] if len(v)>=5 and v[2]=='Monat' and v[3]==f'{m:02}/{y}']
  if not entries:entries=[v for v in rows[1:] if len(v)>=5 and v[2]=='Monat' and v[3]==f'{m}/{y}']
  if not entries:monthly.append(dict(month=f'{y}-{m:02}',status='no monthly archive'));continue
  name,_,_,_,guid=entries[0];p=CACHE/name
  old=ROOT/'analysis/nachttrend/diagnose_16_09/raw'/name
  if not p.exists() and old.exists():p.write_bytes(old.read_bytes())
  if not p.exists():
   if not download:raise FileNotFoundError(name)
   opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))
   with opener.open(r['url'],timeout=60) as response:page=response.read().decode()
   form=Form();form.feed(page);fields=form.values
   module=re.search(r'dnn_ctr(\d+)_',c['FixedCsvDownloadElements']['DateSelectorId'])[1];prefix=f'dnn$ctr{module}$View$'
   fields.update({'__EVENTTARGET':prefix+'btnHiddenNrvSecondlyValueFileDownload','__EVENTARGUMENT':'',prefix+'hFNrvSecondlyValueDownloadFileId':guid,prefix+'hFNrvSecondlyValueDownloadFileName':name})
   req=urllib.request.Request(r['url'],data=urllib.parse.urlencode(fields).encode(),headers={'Content-Type':'application/x-www-form-urlencoded','Referer':r['url']})
   with opener.open(req,timeout=120) as response:body=response.read()
   if not body.startswith(b'PK'):raise ValueError('Not a ZIP: '+name)
   p.write_bytes(body)
  n=0;bad=0;origins={};previous=None;fold=0
  with zipfile.ZipFile(p) as z:
   for member in z.namelist():
    with z.open(member) as f:
     for row in csv.reader(io.TextIOWrapper(f,encoding='utf-8-sig'),delimiter=';'):
      if len(row)!=3 or row[0]=='DATE':continue
      date,clock,value=row
      if date not in origins:origins[date]=datetime.strptime(date,'%d.%m.%Y').date()
      local=datetime.fromisoformat(str(origins[date])+'T'+clock)
      # Archives are in German local wall time; recognize the repeated DST hour.
      if previous is not None and local<previous:fold=1
      if previous is not None and local.date()!=previous.date():fold=0
      previous=local;t=local.replace(tzinfo=TZ,fold=fold).astimezone(timezone.utc)
      if not inside(t):continue
      n+=1;v=number(value)
      if v is None:bad+=1;continue
      ts=int(t.timestamp());bucket=bins[ts//60*60]
      if ts in bucket and bucket[ts]!=v:raise ValueError('Conflicting second')
      bucket[ts]=v
  monthly.append(dict(month=f'{y}-{m:02}',file=name,compressedBytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest(),secondsInWindows=n,invalid=bad))
  print(name,n,'seconds',flush=True)
 data={iso(datetime.fromtimestamp(t,timezone.utc)):round(sum(v.values())/len(v),8) for t,v in bins.items() if len(v)>=57}
 key='rl-srl-soll-minute' if pid==33 else 'rl-frequenz-minute'
 counts={iso(datetime.fromtimestamp(t,timezone.utc)):len(v) for t,v in bins.items()}
 publish(key,'aFRR / SRL-Sollwert · Minutenmittel' if pid==33 else 'ÜNB-Netzfrequenz · Minutenmittel',c['Settings']['DataUnit'],data,r['url'],60,nativeResolutionSeconds=1,sampleCountPerMinute=counts,minimumSamples=57)
 REPORT.append(dict(product=pid,title=c['Settings']['Title'],monthly=monthly,availableMinutes=len(data),rejectedMinutes=sum(len(v)<57 for v in bins.values())))
def main():
 p=argparse.ArgumentParser();p.add_argument('--download',action='store_true');p.add_argument('--seconds',action='store_true');args=p.parse_args()
 configs=json.loads((CACHE/'configs.json').read_text(encoding='utf-8'))
 if not args.seconds and (WEB/'lib/zusatz-regelleistung.json').exists():
  oldcat=json.loads((WEB/'lib/zusatz-regelleistung.json').read_text(encoding='utf-8'));oldinfo=json.loads((WEB/'lib/regelleistung-info.json').read_text(encoding='utf-8'))
  for entry in oldcat:
   if entry['id'] in ['rl-srl-soll-minute','rl-frequenz-minute']:
    CATALOG.append(entry);INFO[entry['blobPath']]=oldinfo[entry['blobPath']]
  if (ROOT/'daten/berichte/regelleistung-import-report.json').exists():REPORT.extend(r for r in json.loads((ROOT/'daten/berichte/regelleistung-import-report.json').read_text(encoding='utf-8'))['products'] if r.get('product') in [33,35])
 jobs=[(r,c) for r in configs for c in r.get('configs',[]) if c['Settings']['ProduktId'] not in [11,15,16,25,26,28,32,33,35]]
 with ThreadPoolExecutor(4) as pool:
  futures=[pool.submit(intervals,j,args.download) for j in jobs]
  for j,f in zip(jobs,futures):
   try:
    r,c,data,missing,monthly,unit=f.result();s=c['Settings'];pid=s['ProduktId'];sid=f"{s['DataType']}-{pid}"
    for col,values in data.items():
     categorical=s['DataType']==10 or col in ['AEP Knappheitskomponente','Mrl-Mol-Abweichung','Srl-Mol-Abweichung','MOL-Abweichung','Netzengpass','Technische Störung Abrufsystem','Technische Störung Anbieter','Test Aktivierung']
     publish('rl-'+sid+'-'+slug(col),s['Title']+' · '+col,'Status' if categorical else unit or 'Status',values,r['url'],s['TimeInterval']*60,nativeResolutionSeconds=s['TimeInterval']*60,productId=pid,originalColumn=col)
    REPORT.append(dict(product=pid,title=s['Title'],monthly=monthly,values={k:len(v) for k,v in data.items()},missing=dict(missing)))
    print(s['Title'],sum(len(v) for v in data.values()),'values',flush=True)
   except Exception as e:
    REPORT.append(dict(title=j[1]['Settings']['Title'],error=str(e)));print('ERROR',REPORT[-1],flush=True)
 if args.seconds:
  for r in configs:
   for c in r.get('configs',[]):
    if c['Settings']['ProduktId'] in [33,35]:
     try:seconds(r,c,args.download)
     except Exception as e:REPORT.append(dict(title=c['Settings']['Title'],error=str(e)));print('ERROR',REPORT[-1],flush=True)
 dump(WEB/'lib/zusatz-regelleistung.json',CATALOG);dump(WEB/'lib/regelleistung-info.json',INFO)
 dump(ROOT/'daten/berichte/regelleistung-import-report.json',dict(windows=[(a.isoformat(),b.isoformat()) for a,b in WINDOWS],products=REPORT,series=len(CATALOG),values=sum(len(json.loads((WEB/'public'/e['blobPath']).read_text(encoding='utf-8'))['data']) for e in CATALOG)))
 if any('error' in r for r in REPORT):raise SystemExit('Import incomplete; see regelleistung-import-report.json')
if __name__=='__main__':main()
