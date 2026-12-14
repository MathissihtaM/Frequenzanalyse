"""Import actual minute NRV values from the official Netztransparenz CSV export.

No interpolation or replacement with quarter-hour balances. Original missing
markers are retained as gaps. Raw exports are cached locally, normalized inputs
remain available to Analytics without a network connection.
"""
from projektpfade import ROOT as PROJECT_ROOT
from pathlib import Path
from datetime import datetime,timezone
from concurrent.futures import ThreadPoolExecutor
import base64,csv,gzip,hashlib,io,json,math,re,urllib.parse,urllib.request

ROOT=PROJECT_ROOT
PAGE='https://www.netztransparenz.de/de-de/regelenergie/nrv-und-rz-saldo/nrv-saldo-minute'
CACHE=ROOT/'.comparison-cache/nrv-minute';CACHE.mkdir(parents=True,exist_ok=True)
WEB=ROOT/'editor/web'
runs=re.findall(r'start: Date.parse\("([^"]+)"\), end: Date.parse\("([^"]+)"\)',(WEB/'lib/measurement-runs.ts').read_text(encoding='utf-8'))
windows=[(datetime.fromisoformat(a.replace('Z','+00:00')),datetime.fromisoformat(b.replace('Z','+00:00'))) for a,b in runs]
months=set()
for lo,hi in windows:
    y,m=lo.year,lo.month
    while datetime(y,m,1,tzinfo=timezone.utc)<hi:
        months.add((y,m));y,m=(y+1,1) if m==12 else (y,m+1)
# Boundary months are deliberately queried too; output remains scoped to runs.
with urllib.request.urlopen(PAGE,timeout=60) as response:page=response.read().decode('utf-8')
config=json.loads(re.search(r'const downloadHandlerConfig = (\{[^\r\n]+\});',page).group(1))
assert config['Settings']['ProduktId']==55 and config['Settings']['TimeInterval']==1

def fetch(month):
    y,m=month;ny,nm=(y+1,1) if m==12 else (y,m+1)
    path=CACHE/f'{y}-{m:02}.csv.gz'
    if path.exists():raw=gzip.decompress(path.read_bytes())
    else:
        payload=dict(LocalFrom=f'{y}-{m:02}-01',LocalTo=f'{ny}-{nm:02}-01',ResultTimeZone='utc',Settings=config['Settings'])
        encoded=base64.b64encode(json.dumps(payload).encode()).decode()
        url='https://www.netztransparenz.de'+config['CsvDownloadApiRoute']+'?'+urllib.parse.urlencode(dict(request=encoded))
        with urllib.request.urlopen(url,timeout=120) as response:raw=response.read()
        path.write_bytes(gzip.compress(raw,mtime=0))
    data={};missing=0;rows=0;status={}
    for row in csv.DictReader(io.StringIO(raw.decode('utf-8-sig')),delimiter=';'):
        if not row.get('Datum'):continue
        assert row['Zeitzone']=='UTC' and row['Einheit']=='MW'
        t=datetime.strptime(row['Datum']+' '+row['von'],'%d.%m.%Y %H:%M').replace(tzinfo=timezone.utc)
        if not any(lo<=t<hi for lo,hi in windows):continue
        rows+=1;value=row['Deutschland'].strip();status[row.get('Status','')]=status.get(row.get('Status',''),0)+1
        if value.upper().replace('.','') in ('','-','NA','N/A','NAN'):missing+=1;continue
        value=float(value.replace('.','').replace(',','.'))
        assert math.isfinite(value)
        key=t.strftime('%Y-%m-%dT%H:%M:%SZ')
        if key in data:assert data[key]==value
        data[key]=value
    print(f'{y}-{m:02}: {len(data)} values, {missing} missing',flush=True)
    return data,dict(month=f'{y}-{m:02}',rows_in_measurement_windows=rows,available=len(data),missing=missing,status_counts=status,raw_sha256=hashlib.sha256(raw).hexdigest())

data={};reports=[]
with ThreadPoolExecutor(2) as pool:
    for values,report in pool.map(fetch,sorted(months)):
        for key,value in values.items():
            if key in data:assert data[key]==value
            data[key]=value
        reports.append(report)
assert data
document=dict(title='NRV-Saldo · minütlich (betrieblich)',unit='MW',data=dict(sorted(data.items())),
    source='Netztransparenz · gemeinsames Portal der deutschen Übertragungsnetzbetreiber',sourceUrl=PAGE,
    nativeResolutionSeconds=60,description='Betrieblicher minütlicher NRV-Saldo aus dem offiziellen Netztransparenz-Export. Zeitstempel in UTC am Intervallanfang; vorhandene Messwerte ohne Interpolation. Historische Veröffentlichung enthält Lücken.',
    aggregationNote='Native minute values; missing markers omitted, no quarter-hour substitution.')
(WEB/'public/lokal/nrv-minute.json').write_text(json.dumps(document,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf-8')
(ROOT/'daten/berichte/nrv-minute-import-report.json').write_text(json.dumps(dict(sourceUrl=PAGE,productId=55,resolutionSeconds=60,windows=[(lo.isoformat(),hi.isoformat()) for lo,hi in windows],monthly=reports,total_available=len(data)),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Native minute values published:',len(data),flush=True)
