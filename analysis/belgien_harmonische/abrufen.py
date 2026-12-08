"""Public, validated Elia physical flows; no authentication or commercial schedules."""
from pathlib import Path
import json,gzip,urllib.request,urllib.parse,hashlib,time
HERE=Path(__file__).resolve().parent
BASE='https://opendata.elia.be/api/explore/v2.1/catalog/datasets/'
PERIODS=[('mainz','2026-09-30T22:00:00Z','2026-10-30T22:00:00Z'),
         ('bonn','2026-11-08T23:00:00Z','2026-11-15T23:00:00Z')]
manifest=[]
for period,start,end in PERIODS:
    for dataset,label,fields,extra in [
        ('ods026','grenzen','datetime,resolutioncode,controlarea,physicalflowatborder',''),
        ('ods124','alegro_betrag','datetime,resolutioncode,assetname,physicalflow'," and assetname = 'LIXHE-ALEGRO 380.115'")]:
        path=HERE/(period+'_'+label+'.json.gz')
        where=f"datetime >= date'{start}' and datetime < date'{end}'"+extra
        params=dict(where=where,select=fields,order_by='datetime',timezone='UTC')
        url=BASE+dataset+'/exports/json?'+urllib.parse.urlencode(params)
        if path.exists():data=json.loads(gzip.decompress(path.read_bytes()))
        else:
            for attempt in range(3):
                try:
                    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Local-frequency-analysis/1.0'}),timeout=90) as r:data=json.load(r)
                    break
                except Exception:
                    if attempt==2:raise
                    time.sleep(2)
            assert isinstance(data,list)
            path.write_bytes(gzip.compress(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
        manifest.append(dict(period=period,dataset=dataset,file=path.name,url=url,records=len(data),sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
        print(period,label,len(data),flush=True)
(HERE/'abruf_provenienz.json').write_text(json.dumps(dict(source='Elia Open Data',requests=manifest,
    direction='ods026 positive = Belgian export; negate Germany border for positive DE to BE. Luxembourg is a separately reported border.',
    official_description='https://opendata.elia.be/explore/dataset/ods026/',
    validation='ods124 ALEGrO magnitude is used as a supplementary consistency check, not as the signed primary series.'),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
