from projektpfade import ROOT as PROJECT_ROOT
from collections import defaultdict
from datetime import datetime, timezone, timedelta
from pathlib import Path
import duckdb
from zusatzquellen import LOAD, LOCAL, WEB, CATALOG, publish, combine, request
import json
import urllib.parse

ROOT = PROJECT_ROOT.parent/"Weeter/data"
from dataclasses import dataclass

@dataclass(frozen=True)
class Region:
    key: str
    name: str
    lat: float
    lon: float

    @property
    def group(self):
        return f"Region {self.name} · 50 km"

BONN = Region("bonn", "Bonn", 50.7374, 7.0982)
MAINZ = Region("mainz", "Mainz-Finthen", 49.985, 8.174)
def capacity(tech, region):
    assets = str(ROOT/f"mastr/2026-11-19/{tech}/*.parquet")
    postal = str(ROOT/"geography/postal_centroids_de.parquet")
    extra = ""
    if tech=="storage":
        extra = """and Technologie_label='Batterie' and (Nettonennleistung>=1000 or SpeMaStRNummer in
        (select MaStRNummer from read_parquet(?) where NutzbareSpeicherkapazitaet>=1000))"""
    first_date=min(t[:10] for t in LOAD)
    last_date=max(t[:10] for t in LOAD)
    query = f"""with units as (
        select coalesce(Breitengrad,latitude) lat, coalesce(Laengengrad,longitude) lon,
        Inbetriebnahmedatum first_day, Nettonennleistung/1000 mw
        from read_parquet(?) a left join read_parquet(?) p on a.Postleitzahl=p.postal_code
        where EinheitBetriebsstatus_label='In Betrieb' and Nettonennleistung>0 and Inbetriebnahmedatum<='{last_date}' {extra})
        select greatest(first_day,date '{first_date}'),sum(mw) from units
        where 12742*asin(sqrt(sin(radians(lat-{region.lat})/2)^2+
          cos(radians(lat))*cos(radians({region.lat}))*sin(radians(lon-{region.lon})/2)^2))<=50 group by 1 order by 1"""
    args = [assets,postal]
    if extra:
        args.append(str(ROOT/"mastr/2026-11-19/storage_plants/*.parquet"))
    rows = duckdb.execute(query,args).fetchall()
    from zoneinfo import ZoneInfo
    dates={t:datetime.fromisoformat(t).astimezone(ZoneInfo("Europe/Berlin")).date() for t in LOAD}
    return {t:sum(mw for day,mw in rows if day<=date) for t,date in dates.items()}

def weather(region=BONN):
    last=(datetime.fromisoformat(max(LOAD))+timedelta(days=1)).strftime('%Y-%m-%d')
    url="https://archive-api.open-meteo.com/v1/archive?"+urllib.parse.urlencode(dict(latitude=region.lat,longitude=region.lon,start_date=min(LOAD)[:10],end_date=last,hourly="shortwave_radiation,wind_speed_100m",wind_speed_unit="ms",timezone="UTC"))
    h=request(url)["hourly"]
    lookup={t:(g,v) for t,g,v in zip(h["time"],h["shortwave_radiation"],h["wind_speed_100m"])}
    pv,wind={},{}
    solar_cap,wind_cap=capacity("solar",region),capacity("wind",region)
    print(region.name+" MW",max(solar_cap.values()),max(wind_cap.values()),flush=True)
    for t in LOAD:
        hour=datetime.fromisoformat(t).replace(minute=0)
        ghi=lookup[(hour+timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M")][0]
        speed=lookup[hour.strftime("%Y-%m-%dT%H:%M")][1]
        if ghi is not None:
            pv[t]=solar_cap[t]*min(1,max(0,0.85*ghi/1000))
        if speed is not None:
            factor=min(1,max(0,(speed**3-3**3)/(12**3-3**3))) if speed<25 else 0
            wind[t]=wind_cap[t]*factor
    for key,label,p in [("pv","PV",pv),("wind","Wind",wind),("ee","Wind + PV",combine([pv,wind]))]:
        publish(region.key+"-"+key,region.name+" · "+label+" (Wettermodell, stündlich)",p,group=region.group,source=url)

def batteries(region=BONN):
    times=sorted({tuple(datetime.fromisoformat(t).isocalendar()[:2]) for t in LOAD})
    output,usage={},{}
    names=set()
    for year,week in times:
        from urllib.error import HTTPError
        try:
            rows=request(f"https://www.energy-charts.info/charts/power/data_unit_eex/de/week_battery_unit_{year}_{week:02}.json")
        except HTTPError as exc:
            if exc.code==404:
                print('Keine Batterie-Stichprobe',year,week,flush=True)
                continue
            raise
        assets=[s for s in rows if s["name"][0]["en"] not in ("Sum","Installed capacity in operation") and "consumption" not in s["name"][0]["en"].lower()]
        installed=next(s["data"] for s in rows if s["name"][0]["en"]=="Installed capacity in operation")
        rated=max(v for v in installed if v is not None)
        names.update(s["name"][0]["en"] for s in assets)
        for i,stamp in enumerate(rows[0]["xAxisValues"]):
            t=datetime.fromtimestamp(stamp/1000,timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            if t not in LOAD or not assets:
                continue
            values=[a["data"][i] for a in assets]
            if any(v is None for v in values):
                continue
            output[t]=sum(max(0,v) for v in values)
            if rated>0:
                usage[t]=output[t]/rated
    if region==BONN:
        publish("batterie-stichprobe","Batterie-Ausspeisung · Energy-Charts-Stichprobe",output,plants=sorted(names))
        wind_pv=[json.loads((LOCAL/(k+".json")).read_text())["data"] for k in ("offshore","onshore","solar")]
        publish("umrichter-anteil","Wind, PV und gemeldete Batterie-Ausspeisung / Last",combine(wind_pv+[output],True),"%")
    cap=capacity("storage",region)
    print("Batterie MW",min(cap.values()),max(cap.values()),sorted(names),flush=True)
    publish(region.key+"-batterie",region.name+" · Großbatterie-Ausspeisung (Modell)",{t:usage[t]*cap[t] for t in usage},group=region.group,reference_plants=sorted(names))

if __name__=="__main__":
    weather()
    batteries()
    (WEB/"lib/zusatz-region.json").write_text(json.dumps(CATALOG,ensure_ascii=False,indent=2),encoding="utf-8")

