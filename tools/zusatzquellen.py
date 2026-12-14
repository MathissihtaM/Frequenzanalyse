from projektpfade import ROOT as PROJECT_ROOT
import gzip, json, math, re, urllib.parse, urllib.request
from urllib.error import HTTPError
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

WEB = PROJECT_ROOT / "editor/web"
LOCAL = WEB / "public/lokal"
LOAD = json.loads((LOCAL / "last.json").read_text())["data"]
MONTHS = sorted({t[5:7] for t in LOAD})
CATALOG = []
def request(url):
    with urllib.request.urlopen(url,timeout=60) as response:
        raw = response.read()
    return json.loads(gzip.decompress(raw) if raw.startswith(b"\x1f\x8b") else raw)

def shard(path, month):
    obj = f"data/{path}/{month}-2026-{path.split('/')[-1]}.json"
    url = "https://firebasestorage.googleapis.com/v0/b/entsomonitor.firebasestorage.app/o/"+urllib.parse.quote(obj,safe="")+"?alt=media"
    try:
        return request(url).get("data",{})
    except HTTPError as exc:
        if exc.code == 404:
            return {}
        raise

def series(path):
    data = {}
    for month in MONTHS:
        data.update(shard(path,month))
    return {t:data[t] for t in LOAD if isinstance(data.get(t),(int,float)) and math.isfinite(data[t])}

def publish(key,label,data,unit="MW",group="Erzeugung und Last",**meta):
    if not data:
        return
    (LOCAL/f"{key}.json").write_text(json.dumps(dict(title=label,unit=unit,data=data,**meta),ensure_ascii=False,separators=(",",":"),allow_nan=False),encoding="utf-8")
    CATALOG.append(dict(id=key,label=label,shortLabel=label,unit=unit,zone="DE_LU",category="markt",group=group,blobPath=f"lokal/{key}.json"))
    print(key,len(data),flush=True)

def combine(parts,share=False):
    return {t: round(sum(p[t] for p in parts)*(100/LOAD[t] if share else 1),5)
            for t in LOAD if LOAD[t]>0 and all(t in p for p in parts)}

def market():
    codes=["B04","B02","B05","B01","B06","B10","B11","B12"]
    with ThreadPoolExecutor(5) as pool:
        gen=dict(zip(codes,pool.map(series,["generation/actual/"+c for c in codes])))
    coal=combine([gen["B02"],gen["B05"]])
    for key,label,values in [("erdgas","Erdgas",gen["B04"]),("kohle","Kohle (Braun- und Steinkohle)",coal),("biomasse","Biomasse (einschl. Biogas)",gen["B01"]),("pumpspeicher","Pumpspeicher · Erzeugung",gen["B10"])]:
        publish(key,label,values)
    # AGEE-Stat 2025, biomass fuels excluding municipal waste (separate ENTSO-E category).
    fraction = 27785 / (10126 + 82 + 27785 + 2713 + 1533 + 158)
    biogas = {t: round(v*fraction,5) for t,v in gen["B01"].items()}
    publish("biogas-modell","Biogas (Biomasse × Jahresanteil 2025)",biogas,fraction=fraction)
    publish("gas-kohle-biogas","Gas, Kohle und geschätztes Biogas / Last",combine([gen["B04"],coal,biogas],True),"%")
    publish("thermisch-anteil","Gas, Kohle und Biomasse / Last",combine([gen["B04"],coal,gen["B01"]],True),"%")
    publish("synchron-anteil","Synchronmaschinen / Last (Näherung)",combine(list(gen.values()),True),"%",components=codes)
    for key,path,label,unit in [
        ("rebap","market/prices/rebap","reBAP · Unterdeckung","€/MWh"),("rebap-over","market/prices/rebap_over","reBAP · Überdeckung","€/MWh"),
        ("nrv-qs","grid/nrv_saldo_quality_assured","NRV-Saldo · qualitätsgesichert","MW"),("nrv-op","grid/nrv_saldo_operational","NRV-Saldo · betrieblich","MW")]:
        publish(key,label,series(path),unit,"Regelenergie",source=path)
    # Native minute export is imported separately; retain it when rebuilding this catalog.
    if (LOCAL/"nrv-minute.json").exists():
        CATALOG.append(dict(id="grid.nrvMin",label="NRV-Saldo · minütlich (betrieblich)",
            shortLabel="NRV-Saldo · minütlich",unit="MW",zone="DE_LU",category="markt",
            group="Regelenergie",blobPath="lokal/nrv-minute.json"))

def plants():
    index=request("https://firebasestorage.googleapis.com/v0/b/entsomonitor.firebasestorage.app/o/data%2Fgeneration%2Fper_plant%2F_index%2F_index.json?alt=media")["data"]
    matches={k:v["plant_name"] for k,v in index.items() if isinstance(v,dict) and re.search(r"knapsack|niehl|wesseling|merheim|goldenberg|niederau[ßs]+em|neurath|dormagen",v.get("plant_name",""),re.I)}
    print("plants",matches,flush=True)

    with ThreadPoolExecutor(4) as pool:
        parts=list(pool.map(series,["generation/per_plant/"+k for k in matches]))
    for (eic,name),p in zip(matches.items(),parts):
        publish("kw-"+eic.lower(),name,p,group="Großkraftwerke bei Bonn",eic=eic)
    parts=[p for p in parts if p and any(v>0 for v in p.values())]
    if parts:
        publish("bonn-kraftwerke","Bonn · meldende Großkraftwerksblöcke",combine(parts),group="Region Bonn · 50 km",blocks={k:v for k,v in matches.items() if any(e["id"]=="kw-"+k.lower() for e in CATALOG)})

if __name__=="__main__":
    market()
    plants()
    (WEB/"lib/zusatz-markt.json").write_text(json.dumps(CATALOG,ensure_ascii=False,indent=2),encoding="utf-8")


