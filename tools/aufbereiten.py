from projektpfade import ROOT as PROJECT_ROOT
import json, math
from pathlib import Path
from datetime import datetime, timezone, timedelta
from collections import defaultdict
market=json.loads((PROJECT_ROOT / 'daten/arbeitsdaten/marktdaten.json').read_text())
runs=[]
labels=['Mainz-Finthen · Oktober','Kurzreihe · 5. November','Kurzreihe · 5.–6. November','Bonn · November']
for meta,label in zip(json.loads((PROJECT_ROOT / 'daten/arbeitsdaten/messdaten_inventar.json').read_text())[1:],labels):
    offset=2 if not runs else 1
    zone=timezone(timedelta(hours=offset))
    step=int(next(iter(meta['intervals_ms'])))
    groups=defaultdict(list)
    with (PROJECT_ROOT / meta['file']).open(encoding='utf-16-le') as source:
        header=next(source).split('\t')
        indices=[header.index(k) for k in ['Frequenz Avg','Vrms ph-n L1N Avg','THD W L1N Avg']]
        first=datetime.strptime(meta['first'],'%d.%m.%Y %H:%M:%S.%f').replace(tzinfo=zone)
        origin=round(first.timestamp()*1000)-step
        for i,line in enumerate(source):
            row=line.split('\t',max(indices)+1)
            key=(origin+i*step)//900000*900
            groups[key].append(tuple(float(row[j].replace(',','.')) for j in indices))
    rows=[]
    for stamp,group in groups.items():
        iso=datetime.fromtimestamp(stamp,timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        freq,volt,thd=zip(*group)
        rows.append([iso, sum(freq)/len(freq), max(abs(x-50) for x in freq)*1000,sum(volt)/len(volt),sum(thd)/len(thd),len(freq),*[series.get(iso) for series in market.values()]])
    runs.append(dict(name=label,step=step,rows=rows))
    print(label,len(rows),flush=True)
(PROJECT_ROOT / 'analytics/data.js').write_text('const runs='+json.dumps(runs,ensure_ascii=False,allow_nan=False)+';',encoding='utf-8')
