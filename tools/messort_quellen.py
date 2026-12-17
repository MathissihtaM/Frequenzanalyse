"""Mainz regional estimates and measurement-location-aware Analytics sources."""
import json
from concurrent.futures import ThreadPoolExecutor
from zusatzquellen import WEB, LOCAL, CATALOG, LOAD, combine, publish, series

# Measurement locations confirmed by the user; all November runs were in Bonn.
RUNS = [
    ("mainz", "2026-09-30T22:00:00Z", "2026-10-30T22:00:00Z"),
    ("bonn", "2026-11-05T08:30:00Z", "2026-11-05T12:45:00Z"),
    ("bonn", "2026-11-05T15:00:00Z", "2026-11-06T07:00:00Z"),
    ("bonn", "2026-11-08T23:00:00Z", "2026-11-15T23:00:00Z"),
]

def mainz_plants():
    from bonn_quellen import MAINZ
    # KW2 is reported as gas and steam turbine. Exclude its legacy aggregate.
    blocks = {"11W0-0000-0196-1":"KMW KW2 GT", "11W0-0000-0197-Z":"KMW KW2 DT",
              "11WD7BISC5GKW3-T":"KMW KW3"}
    with ThreadPoolExecutor(3) as pool:
        values=list(pool.map(series, ["generation/per_plant/"+eic for eic in blocks]))
    assert all(values), "Missing KMW block series"
    publish("mainz-kraftwerke","Mainz · Kraftwerke Mainz-Wiesbaden (3 Blockreihen)",
            combine(values),group=MAINZ.group,blocks=blocks)

def at_measurement_site():
    for key,label in [("pv","PV-Potenzial"),("wind","Windpotenzial"),("ee","Wind- und PV-Potenzial"),
                      ("batterie","Großbatterie-Ausspeisung (Modell)"),("kraftwerke","Gemeldete Großkraftwerksleistung")]:
        values={}
        for place,start,end in RUNS:
            source=json.loads((LOCAL/f"{place}-{key}.json").read_text(encoding="utf-8"))
            values.update({t:v for t,v in source["data"].items() if start<=t<end})
        publish("messort-"+key,label+" am Messort",values,group="Am jeweiligen Messort · 50 km",
                runs=RUNS,location_note="Oktober: Mainz-Finthen; November einschließlich der Kurzreihen am 5. und 5.–6.: Bonn (vom Nutzer bestätigt).")

if __name__=="__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--messort-only", action="store_true",
                        help="Nur Messortquellen aus vorhandenen lokalen Regionaldaten neu zusammensetzen; keine Downloads.")
    args = parser.parse_args()
    if not args.messort_only:
        from bonn_quellen import MAINZ, weather, batteries
        weather(MAINZ)
        batteries(MAINZ)
        mainz_plants()
    at_measurement_site()
    if not args.messort_only:
        (WEB/"lib/zusatz-messort.json").write_text(json.dumps(CATALOG,ensure_ascii=False,indent=2),encoding="utf-8")
