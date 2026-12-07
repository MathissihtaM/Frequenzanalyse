"""Targeted audit of three previously selected formula candidates.

The recipes and windows are fixed. No parameter search, lag search, frequency
difference or frequency slope is performed here. Historical selected arrays are
audited and independently reproduced from current local JSON inputs.
"""
import os
os.environ["OPENBLAS_NUM_THREADS"]="1"
os.environ["OMP_NUM_THREADS"]="1"
from pathlib import Path
from datetime import datetime,timezone
from zoneinfo import ZoneInfo
import json,csv,hashlib,sys
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.ticker import MaxNLocator
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
OLD=ROOT/"results/korrelationen_erweitert"
LOCAL=ROOT/"editor/web/public/lokal"
TZ=ZoneInfo("Europe/Berlin")
SNAPSHOT=HERE/"ausgewaehlte_arrays.npz"
ARCHIVE_PATH=SNAPSHOT if SNAPSHOT.exists() else OLD/"formeln_arrays.npz"
with np.load(ARCHIVE_PATH) as opened_archive:
    archive={key:opened_archive[key] for key in opened_archive.files}
metadata=None if SNAPSHOT.exists() else json.loads((OLD/"formeln_metadaten.json").read_text(encoding="utf-8"))
RECIPES=[
 dict(key="bonn_h7_last",campaign="bonn",x="h7 · mean 12h → diff",y="last · mean 12h → diff",window_hours=12,
      measurement="H7 / 12h-Mittel → Differenz",market="DE-Last / 12h-Mittel → Differenz",
      sources=["h7","last"]),
 dict(key="bonn_h5_residuallast",campaign="bonn",x="h5 · mean 24h",y="Residuallast · mean 24h",window_hours=24,
      measurement="H5 / 24h-Mittel",market="DE-Residuallast / 24h-Mittel",
      sources=["h5","last","solar","onshore","offshore"]),
 dict(key="mainz_h3_pv",campaign="mainz",x="h3 · min 12h",y="solar · max 1h",window_hours=12,
      measurement="H3 / Minimum 12h",market="DE-PV / Maximum 1h",
      sources=["h3","solar"])
]
def source_doc(name):
    return json.loads((LOCAL/(name+".json")).read_text(encoding="utf-8"))
docs={name:source_doc(name) for recipe in RECIPES for name in recipe["sources"] if (LOCAL/(name+".json")).exists()}
source_hashes={name:hashlib.sha256((LOCAL/(name+".json")).read_bytes()).hexdigest() for name in docs}
def rolling(a,h,mode="mean"):
    width=int(h*4)+1
    if mode=="mean":
        valid=np.isfinite(a);c=np.r_[0,np.cumsum(valid)];s=np.r_[0,np.cumsum(np.where(valid,a,0))]
        right=np.arange(1,len(a)+1);left=np.maximum(0,right-width);n=c[right]-c[left]
        return np.divide(s[right]-s[left],n,out=np.full_like(a,np.nan),where=n>0)
    window=sliding_window_view(np.pad(a,(width-1,0),constant_values=np.nan),width)
    return np.nanmin(window,axis=1) if mode=="min" else np.nanmax(window,axis=1)
def corr(x,y):
    finite=np.isfinite(x)&np.isfinite(y)
    x,y=x[finite],y[finite]
    if len(x)<3 or np.std(x)<=1e-12 or np.std(y)<=1e-12:return None
    return float(np.corrcoef(x,y)[0,1])
def keys(times):
    local=[datetime.fromtimestamp(int(t),timezone.utc).astimezone(TZ) for t in times]
    dates=np.array([v.date().isoformat() for v in local])
    slots=np.array([v.hour*4+v.minute//15 for v in local])
    return dates,slots
def factor_codes(a):
    return np.unique(a,return_inverse=True)[1]
def demean(x,codes):
    sums=np.bincount(codes,weights=x);counts=np.bincount(codes)
    return x-(sums/np.maximum(counts,1))[codes]
def residuals(x,dates,slots,which="both"):
    # Alternating projections converge to the simultaneous additive
    # date and clock-slot fixed effects, including an unbalanced DST day.
    a=np.asarray(x,dtype=float).copy()
    a-=a.mean()
    d=factor_codes(dates);s=factor_codes(slots)
    if which=="day":return demean(a,d)
    if which=="clock":return demean(a,s)
    for _ in range(500):
        before=a.copy();a=demean(a,d);a=demean(a,s)
        if np.max(abs(a-before))<1e-12*max(1,np.std(x)):break
    return a
def metrics(times,x,y):
    finite=np.isfinite(x)&np.isfinite(y)
    times,x,y=times[finite],x[finite],y[finite]
    dates,slots=keys(times)
    out={"n":len(x),"local_dates":len(np.unique(dates)),"raw_r":corr(x,y),"clock_r":None,"day_r":None,"both_r":None}
    if not len(x):return out
    for name in ["clock","day","both"]:
        out[name+"_r"]=corr(residuals(x,dates,slots,name),residuals(y,dates,slots,name))
    out["start_local"]=datetime.fromtimestamp(int(times.min()),timezone.utc).astimezone(TZ).isoformat()
    out["end_local"]=datetime.fromtimestamp(int(times.max()),timezone.utc).astimezone(TZ).isoformat()
    out["elapsed_span_hours"]=float((times.max()-times.min())/3600)
    out["quarter_hour_support_hours"]=len(times)/4
    dc=factor_codes(dates);sc=factor_codes(slots);nd=int(dc.max()+1);ns=int(sc.max()+1)
    parents=list(range(nd+ns))
    def find(i):
        while parents[i]!=i:
            parents[i]=parents[parents[i]];i=parents[i]
        return i
    for a,b in zip(dc,sc):
        pa,pb=find(int(a)),find(nd+int(b))
        if pa!=pb:parents[pa]=pb
    components=len({find(i) for i in range(nd+ns)})
    out["time_control_model_rank"]=nd+ns-components
    out["time_control_residual_degrees_of_freedom"]=len(times)-(nd+ns-components)
    out["n_clock_slots"]=ns
    out["n_date_levels"]=nd
    out["clock_slots_on_multiple_dates"]=sum(len(np.unique(dates[sc==v]))>=2 for v in range(ns))
    out["measurement_unique_values"]=len(np.unique(x))
    out["market_unique_values"]=len(np.unique(y))
    return out
def bootstrap(times,x,y,reps=500):
    if bootstrap_cache:
        return bootstrap_cache.pop(0)
    finite=np.isfinite(x)&np.isfinite(y)
    times,x,y=times[finite],x[finite],y[finite]
    if corr(x,y) is None:return {"ci95":None,"leave_day_out":[]}
    dates,slots=keys(times);unique=np.unique(dates)
    blocks=[np.where(dates==date)[0] for date in unique]
    rng=np.random.default_rng(20261207)
    values=[]
    for _ in range(reps):
        picks=rng.integers(0,len(blocks),len(blocks))
        idx=np.concatenate([blocks[k] for k in picks])
        draw_days=np.concatenate([np.full(len(blocks[k]),j) for j,k in enumerate(picks)])
        a=residuals(x[idx],draw_days,slots[idx])
        b=residuals(y[idx],draw_days,slots[idx])
        r=corr(a,b)
        if r is not None:values.append(r)
    lo=[]
    for date in unique:
        mask=dates!=date
        r=corr(residuals(x[mask],dates[mask],slots[mask]),residuals(y[mask],dates[mask],slots[mask]))
        lo.append({"omitted":date,"r":r})
    return {"ci95":[float(v) for v in np.quantile(values,[.025,.975])] if values else None,
            "bootstrap_reps":reps,"valid_bootstrap_reps":len(values),"leave_day_out":lo}
def old_pair(recipe,campaign):
    key=recipe["key"]+"_"+campaign
    if key+"_times" in archive:
        return archive[key+"_times"],archive[key+"_x"],archive[key+"_y"]
    i=next(i for i,row in enumerate(metadata["measurement"]) if row["label"]==recipe["x"])
    j=next(j for j,row in enumerate(metadata["market"]) if row["label"]==recipe["y"])
    mi=int(np.where(archive["measurement_indices"]==i)[0][0])
    mj=int(np.where(archive["market_indices"]==j)[0][0])
    return archive[campaign+"_times"],archive[campaign+"_measurements"][:,mi],archive[campaign+"_markets"][:,mj]
def current_pair(recipe,times):
    def get(name):
        values=docs[name]["data"]
        return np.array([values.get(datetime.fromtimestamp(int(t),timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),np.nan) for t in times])
    if recipe["key"]=="bonn_h7_last":
        return np.r_[np.nan,np.diff(rolling(get("h7"),12))],np.r_[np.nan,np.diff(rolling(get("last"),12))]
    if recipe["key"]=="bonn_h5_residuallast":
        return rolling(get("h5"),24),rolling(get("last")-get("solar")-get("onshore")-get("offshore"),24)
    return rolling(get("h3"),12,"min"),rolling(get("solar"),1,"max")
bootstrap_cache=[]
if "--reuse-bootstrap" in sys.argv:
    cached=json.loads((HERE/"kontrollen.json").read_text(encoding="utf-8"))
    bootstrap_cache=[r["variants"][regime]["all"]["both_controls_day_bootstrap"] for r in cached["results"] for regime in ["all_hours","local_06_20"]]
all_results=[]
selected_arrays={}
for recipe in RECIPES:
    for campaign in ["mainz","bonn"]:
        t,x,y=old_pair(recipe,campaign)
        current_available=all(name in docs for name in recipe["sources"])
        cx,cy=current_pair(recipe,t) if current_available else (np.full_like(x,np.nan),np.full_like(y,np.nan))
        finite=np.isfinite(x)&np.isfinite(y)&np.isfinite(cx)&np.isfinite(cy)
        reproduction={"available":current_available,"shared_n":int(finite.sum()),"archived_raw_r":corr(x,y),"current_local_raw_r":corr(cx,cy),
             "measurement_max_abs_difference":float(np.max(abs(x[finite]-cx[finite]))) if finite.any() else None,
             "market_max_abs_difference":float(np.max(abs(y[finite]-cy[finite]))) if finite.any() else None,
             "measurement_mask_equal":bool(np.array_equal(np.isfinite(x),np.isfinite(cx))),
             "market_mask_equal":bool(np.array_equal(np.isfinite(y),np.isfinite(cy)))}
        # Main report is explicitly historical arrays. Current reproduction is a sensitivity.
        dates,slots=keys(t)
        daylight=(slots>=24)&(slots<80)
        halfway=len(t)//2;split=len(t)*2//3
        first_day=t.min()+86400
        partitions={
            "all":np.ones(len(t),dtype=bool),
            "first_half":np.arange(len(t))<halfway,
            "second_half":np.arange(len(t))>=halfway,
            "second_half_guard24h":np.arange(len(t))>=halfway+96,
            "training_first_2of3":np.arange(len(t))<split,
            "test_last_third":np.arange(len(t))>=split,
            "test_guard24h":np.arange(len(t))>=split+96,
            "after_initial_24h":t>=first_day,
        }
        result={"recipe":recipe,"campaign":campaign,"input":"archived selected arrays, Dec 3 2026",
                "current_local_reproduction":reproduction,"variants":{}}
        for regime,clock_mask in [("all_hours",np.ones(len(t),dtype=bool)),("local_06_20",daylight)]:
            subgroup={}
            for part,mask in partitions.items():
                use=mask&clock_mask
                subgroup[part]=metrics(t[use],x[use],y[use])
            result["variants"][regime]=subgroup
            use=clock_mask&np.isfinite(x)&np.isfinite(y)
            subgroup["all"]["both_controls_day_bootstrap"]=bootstrap(t[use],x[use],y[use])
            tx,xx,yy=t[use],x[use],y[use]
            dd,ss=keys(tx)
            if len(xx):
                xxclean=residuals(xx,dd,ss);yyclean=residuals(yy,dd,ss)
                # Empirical correlation of adjacent increments after the fixed original recipes.
                # This differs from a frequency slope, and involves H/market only.
                adjacent=np.diff(tx)==900
                subgroup["all"]["adjacent_increments_r"]=corr(np.diff(xx)[adjacent],np.diff(yy)[adjacent])
        if recipe["key"]=="bonn_h7_last" and current_available:
            # For full windows, diff(mean_W(z)) = (z_t-z_(t-W-1))/(W+1).
            # A 12h inclusive window has 49 samples, hence a 12h15m endpoint difference.
            zt={name:np.array([docs[name]["data"].get(datetime.fromtimestamp(int(v),timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),np.nan) for v in t]) for name in ["h7","last"]}
            for name,output in [("h7",x),("last",y)]:
                identity=(zt[name][49:]-zt[name][:-49])/49
                error=abs(output[49:]-identity)
                result.setdefault("endpoint_identity",{})[name]={"lag_samples":49,"lag_hours":12.25,"max_abs_error":float(np.nanmax(error))}
        all_results.append(result)
        selected_arrays[recipe["key"]+"_"+campaign+"_times"]=t
        selected_arrays[recipe["key"]+"_"+campaign+"_x"]=x
        selected_arrays[recipe["key"]+"_"+campaign+"_y"]=y
        print(recipe["key"],campaign,"archived",corr(x,y),"current",corr(cx,cy),
              "both",result["variants"]["all_hours"]["all"]["both_r"],
              "PVday_both",result["variants"]["local_06_20"]["all"]["both_r"],flush=True)

provenance={
 "scope":"Three fixed historical candidates, both campaigns separately. No new parameter search.",
 "source_code_read":["results/korrelationen_erweitert/formeln.py","results/korrelationen_erweitert/formeln_verifizieren.ts","results/korrelationen_erweitert/formeln_konfigurationen.json"],
 "input_archive":str(ARCHIVE_PATH.relative_to(ROOT)),
 "input_archive_sha256":hashlib.sha256(ARCHIVE_PATH.read_bytes()).hexdigest(),
 "current_local_sha256":source_hashes,
 "timezone":"Europe/Berlin; daylight gate 06:00 <= local time <20:00 applied to BOTH aligned outputs after original rolling recipes.",
 "guard":"96 quarter-hour steps (24h) excluded after the fixed half or first2/3 cut. The test recipe still uses only its causal past.",
 "controls":"Simultaneous additive date and local quarter-hour fixed effects fitted to each displayed subset, on both X and Y.",
 "effective_sample":"Mainz has30 local dates, Bonn 7. Quarter-hour n and rolling points are dependent. Exact effective independent days are unidentified and may be fewer than calendar days because smoothing crosses dates.",
 "selection":"The historical recipes and all comparisons were selected from past data. The retrospective temporal splits are sensitivity checks, not clean prospective validation.",
 "bootstrap":"500 resamples of whole local calendar days, re-fitting both time effects, no correction for past selection or multi-day dependence.",
 "pv_gate":"Residual-load recipe contains PV too, therefore the fixed local06–20 comparison is provided for all three recipes.",
 "frequency":"No frequency slope or frequency difference is computed."
}
(HERE/"kontrollen.json").write_text(json.dumps({"provenance":provenance,"results":all_results},ensure_ascii=False,indent=2),encoding="utf-8")
if not SNAPSHOT.exists():
    np.savez_compressed(SNAPSHOT,**selected_arrays)
# Concise machine-readable table
table=[]
for result in all_results:
    for regime,parts in result["variants"].items():
        for part,m in parts.items():
            table.append({"recipe":result["recipe"]["key"],"campaign":result["campaign"],"hours":regime,"part":part,
                          **{k:v for k,v in m.items() if not isinstance(v,(dict,list))}})
with (HERE/"kennzahlen.csv").open("w",encoding="utf-8-sig",newline="") as out:
    fields=list(dict.fromkeys(k for row in table for k in row))
    writer=csv.DictWriter(out,fieldnames=fields);writer.writeheader();writer.writerows(table)

plt.rcParams.update({"font.family":"DejaVu Sans","font.size":10,"axes.spines.top":False,"axes.spines.right":False,
 "axes.labelcolor":"#333333","text.color":"#222222","axes.edgecolor":"#888888","figure.facecolor":"white"})
fig,axes=plt.subplots(3,2,figsize=(11,12),layout="constrained")
for rr,recipe in enumerate(RECIPES):
    result=next(r for r in all_results if r["recipe"]["key"]==recipe["key"] and r["campaign"]==recipe["campaign"])
    t,x,y=old_pair(recipe,recipe["campaign"])
    finite=np.isfinite(x)&np.isfinite(y)
    t,x,y=t[finite],x[finite],y[finite]
    dd,ss=keys(t)
    if recipe["key"]=="mainz_h3_pv":
        gate=(ss>=24)&(ss<80);t,x,y,dd,ss=t[gate],x[gate],y[gate],dd[gate],ss[gate]
    for col,(xx,yy) in enumerate([(x,y),(residuals(x,dd,ss),residuals(y,dd,ss))]):
        ax=axes[rr,col]
        ax.scatter(xx,yy,s=9,alpha=.3,color="#35675d",edgecolors="none",rasterized=True)
        if corr(xx,yy) is not None:
            coef=np.polyfit(xx,yy,1);ends=np.array([xx.min(),xx.max()])
            ax.plot(ends,np.polyval(coef,ends),color="#a45539",linewidth=1.2)
        r=corr(xx,yy)
        label="Originalrezept" if col==0 else "Tagesprofil + Tagesniveau entfernt"
        daylabel=" · 06–20 lokal" if recipe["key"]=="mainz_h3_pv" else ""
        ax.set_title(f'{recipe["campaign"].capitalize()}{daylabel}\n{label} · r={r:+.5g} · n={len(xx)}',loc="left",fontsize=10)
        ax.set_xlabel(recipe["measurement"]);ax.set_ylabel(recipe["market"])
        ax.xaxis.set_major_locator(MaxNLocator(4));ax.yaxis.set_major_locator(MaxNLocator(4))
        ax.grid(alpha=.12);ax.set_axisbelow(True)
fig.savefig(HERE/"kontrollen.png",dpi=170)
plt.close(fig)

def fmt(x):return "—" if x is None else f"{x:+.5g}".replace(".",",")
lines=["# Prüfung früherer stark geglätteter Formeln","",
 "Drei vorab festgehaltene frühere Rezepte wurden separat für Mainz und Bonn geprüft. Es wurde kein neuer Parameter- oder Fensterlauf durchgeführt. Die Primärprüfung verwendet die archivierten ausgewählten Zeitreihen von 3. Dezember und weist eine unabhängige Rekonstruktion aus aktuellen lokalen Quelldateien gesondert aus.","",
 "Die dargestellten rückblickenden Zeitaufteilungen sind Sensitivitätsprüfungen. Nach der früheren breit angelegten Auswahl sind sie keine saubere unabhängige Validierung. Die Hauptzeile des direkten PV-Rezepts H3/PV verwendet ausschließlich 06–20 Uhr lokal auf BEIDEN Quellen; ein 24h-Blick bleibt eine separate Zusatzdiagnostik.","",
 "| Rezept / Kampagne | Original r | nur Tagesprofil entfernt | nur Tagesniveau entfernt | beide Kontrollen | n / lokale Tage |",
 "|---|---:|---:|---:|---:|---|"]
for r in all_results:
    regime="local_06_20" if r["recipe"]["key"]=="mainz_h3_pv" else "all_hours"
    m=r["variants"][regime]["all"]
    lines.append(f'| {r["recipe"]["key"]} / {r["campaign"]} | {fmt(m["raw_r"])} | {fmt(m["clock_r"])} | {fmt(m["day_r"])} | {fmt(m["both_r"])} | {m["n"]} / {m["local_dates"]} |')
lines+=["","## Tageszeitkontrolle 06–20 Uhr","",
 "Das feste lokale Zeitfenster 06:00≤t<20:00 wurde auf beide zeitgleichen Diagrammausgaben angewandt. Die ursprünglichen gleitenden Fenster wurden beibehalten, einschließlich ihres nächtlichen Rückblicks. Auch Residuallast enthält PV, daher ist diese Zusatzprüfung für alle drei Rezepte vorhanden.","",
 "| Rezept / Kampagne | Original r tagsüber | beide Kontrollen tagsüber | n / lokale Tage |",
 "|---|---:|---:|---|"]
for r in all_results:
    m=r["variants"]["local_06_20"]["all"]
    lines.append(f'| {r["recipe"]["key"]} / {r["campaign"]} | {fmt(m["raw_r"])} | {fmt(m["both_r"])} | {m["n"]} / {m["local_dates"]} |')
lines+=["","## Zeitaufteilungen","",
 "Abstand zur Trainingsgrenze beziehungsweise Halbgrenze sind pauschal mindestens 24h. Damit sind die 12/24h-Rückblickfenster vom vorangegangenen Teil getrennt. Bonn verbleiben nach der ersten 2/3-Auswahl und 24h-Abstand nur 128 Viertelstundenwerte. Tagesprofile und Tagesniveaus werden in jedem Teilstück neu angepasst.","",
 "| Rezept / Zielkampagne | erste Hälfte raw / bereinigt | zweite Hälfte nach24h raw / bereinigt | erste2/3 raw / bereinigt | letztes1/3 nach24h raw / bereinigt |",
 "|---|---|---|---|---|"]
for r in all_results:
    if r["campaign"]!=r["recipe"]["campaign"]:continue
    regime="local_06_20" if r["recipe"]["key"]=="mainz_h3_pv" else "all_hours"
    a=r["variants"][regime]
    f=lambda key:fmt(a[key]["raw_r"])+" / "+fmt(a[key]["both_r"])+f' (n={a[key]["n"]})'
    lines.append(f'| {r["recipe"]["key"]} / {r["campaign"]} | {f("first_half")} | {f("second_half_guard24h")} | {f("training_first_2of3")} | {f("test_guard24h")} |')
lines+=["","## Kurzer Bonner PV-Tageszeit-Test",
 "",
 "Beim H5/Residuallast-Rezept erreicht das rückblickende letzte Drittel nach 24h-Abstand und Beschränkung auf 06–20 Uhr einen bereinigten Wert von r=−0,99370. Dahinter stehen nur 72 Viertelstundenwerte aus zwei angeschnittenen Tagen. Der gemeinsame Tagesprofil-/Tagesniveau-Ansatz hat Rang 57 und lediglich 15 lineare Residualfreiheitsgrade. Nur 16 Viertelstundenpositionen von 16:00 bis 19:45 sind an beiden Tagen vertreten. Die 40 nur am zweiten Tag beobachteten Uhrzeitpositionen haben nach Slotbereinigung praktisch keine Residuen. Der Wert vergleicht somit hauptsächlich 16 stark geglättete Tagesdifferenz-Kontraste. Er ist keine unabhängige Bestätigung aus 72 unabhängigen Beobachtungen und wurde nach der ursprünglichen breiten Auswahl betrachtet. Ohne Tageszeitfilter fällt im selben kurzen Bonner Test der bereinigte Wert auf −0,24038.",
 "",
 "## Glättung und Informationsgehalt","",
 "Das ursprüngliche gleitende12h-Mittel enthält49 Viertelstundenwerte, das24h-Mittel97, jeweils einschließlich beider Grenzen. Für vollständig besetzte Fenster gilt exakt ΔMittel12h(z)t=(zt−zt−49)/49. Der H7/Last-Treffer vergleicht somit im Wesentlichen12h15m-Endpunktänderungen beider Quellen. Das ist eine langsamere Änderungsgröße und liefert keine671 unabhängigen Messungen. Die Identität wird numerisch geprüft.",
 "",
 "Die Bonner Prüfung des letzten Drittels nach24h-Abstand reicht vom 14. November 16:00 bis 15. November 23:45 lokal, also 128 Viertelstunden, 32 Stunden Rasterabdeckung und nur zwei angeschnittene Kalendertage. Nach Schätzung von Tagesprofil und Tagesniveau verbleiben 31 lineare Residualfreiheitsgrade; diese sind wegen zeitlicher Abhängigkeit keine 31 unabhängigen Messungen. Der Mainzer PV-Test umfasst 22.–30. Oktober, 06–20 Uhr lokal, 504 gepaarte Viertelstunden über neun Tage.",
 "",
 "Mainz hat 30 lokale Kalendertage, Bonn 7. Durch die 12/24h-Glättung können selbst diese Tagesblöcke abhängig sein. Eine belastbare genaue Zahl unabhängiger Tage lässt sich daraus nicht bestimmen. Die nachgelagerten Tagesbootstrap-Intervalle in kontrollen.json berücksichtigen ganze Tagesblöcke, aber keine Auswahlverzerrung oder mehrtägige Abhängigkeit.",
 "",
 "Mess- und Marktseite besitzen keine gemeinsame rechnerische Quellkomponente. Daher besteht hier keine unmittelbare Teil-Ganzes-Identität zwischen X undY. Die Glättung kann jedoch gemeinsame langsame Pegel, Tageszyklen und Kampagnentrends stark hervorheben. H3 ist in Bonn konstant und dort nicht auswertbar. H1 wird in keinem Rezept verwendet.",
 "",
 "Die signierten Hn sind Leistungsharmonische laut Fluke-Export. Es wird keine Kausalwirkung eines Marktes auf lokale Harmonische behauptet. Oktober-DST verwendet für Kontrollen Europe/Berlin, bei bestehender Unsicherheit der ursprünglich fest mitUTC+2 importierten Gerätezeit.",
 "",
 "## Reproduzierbarkeit","",
 "audit.py verwendet bevorzugt den mitgelieferten ausgewaehlte_arrays.npz-Snapshot; die alten vollständigen Suchartefakte sind damit entbehrlich. Sind lokale JSON-Quellen vorhanden, werden die ursprünglichen Operatorrezepte zusätzlich daraus rekonstruiert. Ohne diese optionalen Quelldateien bleiben die Snapshot-Kontrollen vollständig ausführbar. audit.py erzeugt kontrollen.json, kennzahlen.csv, ausgewählte Originalrezept-Arrays und kontrollen.png. Die JSON-Datei dokumentiert SHA256 des ausgewählten Input-Snapshots und verfügbarer aktueller Inputs, Rekonstruktionsdifferenzen, Teilstücke, Tages-Auslasskontrollen und 500 Tagesbootstrap-Wiederholungen. Originaldateien und ältere Ergebnisse wurden nicht verändert."
]
(HERE/"BERICHT.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
print("Written",HERE)
