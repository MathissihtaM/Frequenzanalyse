from projektpfade import ROOT as PROJECT_ROOT
import json,gzip,urllib.request,urllib.parse,concurrent.futures, pathlib
paths=['market/prices/day_ahead','load/actual_total_load','generation/actual/B16','generation/actual/B18','generation/actual/B19']
def fetch(pair):
    path,month=pair
    obj=f"data/{path}/{month}-2026-{path.split('/')[-1]}.json"
    url='https://firebasestorage.googleapis.com/v0/b/entsomonitor.firebasestorage.app/o/'+urllib.parse.quote(obj,safe='')+'?alt=media'
    with urllib.request.urlopen(url,timeout=40) as response: raw=response.read()
    doc=json.loads(gzip.decompress(raw) if raw.startswith(b'\x1f\x8b') else raw)
    values=doc['data']
    print(path,month,len(values),next(iter(values.items()),None),flush=True)
    return path,values
data={p:{} for p in paths}
with concurrent.futures.ThreadPoolExecutor(5) as pool:
    for path,values in pool.map(fetch,[(p,m) for p in paths for m in ['09','10','11']]): data[path].update(values)
(PROJECT_ROOT / 'daten/arbeitsdaten/marktdaten.json').write_text(json.dumps(data))
