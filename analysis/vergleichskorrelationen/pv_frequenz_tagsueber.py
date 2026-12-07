"""PV ramps versus frequency levels: paired daylight data and clock-profile control."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import csv
import json
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter

HERE = Path(__file__).resolve().parent
DATA = HERE.parents[1] / 'editor/web/public/lokal'
TZ = ZoneInfo('Europe/Berlin')
PERIODS = [
    ('Juli 2025', '2025-06-30T22:00:00Z', '2025-07-31T22:00:00Z'),
    ('Oktober 2025', '2025-09-30T22:00:00Z', '2025-10-31T23:00:00Z'),
    ('Juli 2026', '2026-06-30T22:00:00Z', '2026-07-31T22:00:00Z'),
    ('Oktober 2026 · 1.–30.', '2026-09-30T22:00:00Z', '2026-10-30T22:00:00Z'),
]

def load(name, field):
    doc = json.loads((DATA / (name + '.json')).read_text(encoding='utf-8'))
    return {int(datetime.fromisoformat(t).timestamp()): float(v) for t, v in doc[field].items()}

pv = load('solar', 'data')
freq = load('freq', 'data15Minute')
slope = load('freq', 'slope15PerMinute')

def corr(a, b):
    return float(np.corrcoef(a, b)[0, 1]) if len(a) > 2 and np.std(a) > 0 and np.std(b) > 0 else None

def residual(v, groups):
    n = np.bincount(groups)
    total = np.bincount(groups, weights=v)
    return v - total[groups] / n[groups]

def day_bootstrap(a, b, groups, timestamps):
    """Resample complete local dates; refit both clock profiles in every replicate."""
    days = [datetime.fromtimestamp(int(t), TZ).date() for t in timestamps]
    unique = sorted(set(days)); lookup = {d:i for i,d in enumerate(unique)}
    di = np.array([lookup[d] for d in days])
    sufficient = np.zeros((6, len(unique), 96))
    for k, value in enumerate((np.ones(len(a)), a, b, a*a, b*b, a*b)):
        np.add.at(sufficient[k], (di, groups), value)
    rng = np.random.default_rng(20261207)
    weights = rng.multinomial(len(unique), np.full(len(unique),1/len(unique)), size=2000)
    n,sx,sy,sxx,syy,sxy = np.einsum('bd,kds->kbs',weights,sufficient)
    safe = np.where(n>0,n,1)
    residual_cross=(sxy-sx*sy/safe).sum(axis=1)
    residual_x=(sxx-sx*sx/safe).sum(axis=1)
    residual_y=(syy-sy*sy/safe).sum(axis=1)
    clean_r=residual_cross/np.sqrt(residual_x*residual_y)
    count=n.sum(axis=1); x=sx.sum(axis=1); y=sy.sum(axis=1)
    raw_r=(sxy.sum(axis=1)-x*y/count)/np.sqrt((sxx.sum(axis=1)-x*x/count)*(syy.sum(axis=1)-y*y/count))
    return dict(raw_r_95pct=np.quantile(raw_r,[.025,.975]).tolist(),clean_r_95pct=np.quantile(clean_r,[.025,.975]).tolist(),replicates=2000,unit='local calendar day')

def fmt(value):
    return format(value, '#.5g').replace('.', ',')

formatter = FuncFormatter(lambda v, p: fmt(v))
summaries, points, profiles, datasets = [], [], [], []
for period, start, end in PERIODS:
    lo, hi = [int(datetime.fromisoformat(t).timestamp()) for t in (start, end)]
    times = np.arange(lo, hi - 900, 900)
    valid = [int(t) for t in times if t in freq and t in slope and t in pv and t + 900 in pv]
    t = np.array(valid)
    power = np.array([pv[v] for v in valid])
    next_power = np.array([pv[v + 900] for v in valid])
    x = next_power - power
    y = np.array([(freq[v] - 50) * 1000 for v in valid])
    fs = np.array([slope[v] * 1000 for v in valid])
    slot = np.array([datetime.fromtimestamp(v, TZ).hour * 4 + datetime.fromtimestamp(v, TZ).minute // 15 for v in valid])
    for threshold in (500, 1000):
        mask = (power > threshold) & (next_power > threshold)
        a, b, groups = x[mask], y[mask], slot[mask]
        ar, br = residual(a, groups), residual(b, groups)
        for g in np.unique(groups):
            assert abs(ar[groups==g].mean()) < 1e-8
            assert abs(br[groups==g].mean()) < 1e-8
        unique = np.unique(groups)
        ap = np.array([a[groups == g].mean() for g in unique])
        bp = np.array([b[groups == g].mean() for g in unique])
        # A profile with very few contributing dates should not determine its correlation.
        n_per_slot = np.array([(groups == g).sum() for g in unique])
        covered = n_per_slot >= 10
        summary = dict(period=period, threshold_MW=threshold, n=int(mask.sum()),
            profile_slots=int(covered.sum()), r_profile=corr(ap[covered], bp[covered]),
            r_individual=corr(a, b), r_without_daily_profile=corr(ar, br),
            r_without_quarter_of_hour=corr(residual(a, groups % 4), residual(b, groups % 4)),
            r_vs_frequency_slope=corr(a, fs[mask]),
            r_vs_frequency_slope_without_daily_profile=corr(ar, residual(fs[mask], groups)),
            min_local_hour=float(unique.min()/4), max_local_hour=float(unique.max()/4))
        # Confirm timing sensitivity with a centered PV derivative, aligned to f(t).
        central = mask & np.array([v - 900 in pv and pv.get(v - 900, 0) > threshold for v in valid])
        cx = np.array([(pv[v + 900] - pv[v - 900]) / 2 for v in t[central]])
        cy = y[central]; cg = slot[central]
        summary.update(n_centered=int(central.sum()), r_centered=corr(cx, cy),
            r_centered_without_daily_profile=corr(residual(cx,cg),residual(cy,cg)))
        if threshold == 500:
            summary['day_bootstrap'] = day_bootstrap(a,b,groups,t[mask])
        summaries.append(summary)
        if threshold != 500:
            continue
        datasets.append((period, a, b, ar, br, summary))
        profiles.append((period, unique/4, ap, bp, n_per_slot, summary))
        for i, stamp in enumerate(t[mask]):
            points.append(dict(period=period, utc=datetime.fromtimestamp(int(stamp), ZoneInfo('UTC')).isoformat(),
                pv_delta_MW=float(a[i]), frequency_deviation_mHz=float(b[i]),
                pv_delta_residual_MW=float(ar[i]), frequency_residual_mHz=float(br[i])))

# Paired means only, no smoothing; all panels share the same scales and zero positions.
fig, axes = plt.subplots(2, 2, figsize=(12, 8), layout='constrained')
xlim = (min(p[1].min() for p in profiles)-.25, max(p[1].max() for p in profiles)+.25)
amax = max(np.abs(p[2]).max() for p in profiles)*1.12
bmax = max(np.abs(p[3]).max() for p in profiles)*1.12
for ax, (period, hour, a, b, n, summary) in zip(axes.flat, profiles):
    twin = ax.twinx()
    covered = n >= 10
    ax.plot(hour, np.where(covered,a,np.nan), color='#ac752b', lw=1.7)
    twin.plot(hour, np.where(covered,b,np.nan), color='#2e7186', lw=1.7)
    ax.set_ylim(-amax,amax); twin.set_ylim(-bmax,bmax)
    ax.set_xlim(*xlim); ax.set_xticks(np.arange(4,23,2), [f'{h:02}:00' for h in range(4,23,2)])
    ax.set_title(f'{period}\nr Tagesprofil = {fmt(summary["r_profile"])}', loc='left', fontsize=11)
    ax.set_xlabel('Blockbeginn · Europe/Berlin')
    ax.set_ylabel('PV-Änderung (MW / 15 min)', color='#ac752b')
    twin.set_ylabel('Frequenz − 50 Hz (mHz)', color='#2e7186')
    ax.yaxis.set_major_formatter(formatter); twin.yaxis.set_major_formatter(formatter)
    ax.axhline(0,color='#899a94',lw=.7); ax.grid(color='#e1e6e2',lw=.5)
    ax.spines[['top']].set_visible(False);twin.spines[['top']].set_visible(False)
fig.suptitle('PV-Änderung und Frequenz · mittlerer Tagesverlauf\nNur gepaarte Werte mit PV > 500 MW an beiden Zeitpunkten', x=.01, ha='left', fontsize=14)
fig.savefig(HERE/'pv_frequenz_tagesprofile.png',dpi=180)
fig.savefig(HERE/'pv_frequenz_tagesprofile.svg');plt.close(fig)

fig, axes = plt.subplots(4,2,figsize=(11.5,12.5),layout='constrained',sharex=True,sharey=True)
amax=max(np.abs(v).max() for _,a,b,ar,br,_ in datasets for v in (a,ar))*1.06
bmax=max(np.abs(v).max() for _,a,b,ar,br,_ in datasets for v in (b,br))*1.06
for row,(period,a,b,ar,br,summary) in enumerate(datasets):
    for col,(xx,yy,color) in enumerate(((a,b,'#39758a'),(ar,br,'#9b6b32'))):
        ax=axes[row,col]
        ax.scatter(xx,yy,s=5,alpha=.25,color=color,edgecolors='none',rasterized=True)
        grid=np.array([-amax,amax]);ax.plot(grid,np.polyval(np.polyfit(xx,yy,1),grid),color='#263f3b',lw=1.3)
        ax.set_title(f'{period} · r = {fmt(corr(xx,yy))} · n = {len(xx)}',loc='left',fontsize=9)
        ax.set_xlim(-amax,amax);ax.set_ylim(-bmax,bmax)
        ax.axhline(0,color='#9da9a3',lw=.6);ax.axvline(0,color='#9da9a3',lw=.6)
        ax.xaxis.set_major_formatter(formatter);ax.yaxis.set_major_formatter(formatter)
        ax.tick_params(labelbottom=True,labelleft=True,labelsize=8)
        ax.grid(color='#e1e6e2',lw=.5);ax.set_axisbelow(True);ax.spines[['top','right']].set_visible(False)
fig.suptitle('PV-Änderung und Frequenz · einzelne Viertelstunden\nLinks: vor Bereinigung · Rechts: mittleres Tagesprofil abgezogen',x=.01,ha='left',fontsize=14)
fig.supxlabel('PV-Änderung (MW / 15 min) · rechts Abweichung vom Tagesprofil')
fig.supylabel('Frequenz − 50 Hz (mHz) · rechts Abweichung vom Tagesprofil')
fig.savefig(HERE/'pv_frequenz_korrelationen.png',dpi=180)
fig.savefig(HERE/'pv_frequenz_korrelationen.svg');plt.close(fig)

(HERE/'pv_frequenz_tagsueber.json').write_text(json.dumps(summaries,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
with (HERE/'pv_frequenz_tagsueber_punkte.csv').open('w',encoding='utf-8-sig',newline='') as file:
    writer=csv.DictWriter(file,fieldnames=points[0]);writer.writeheader();writer.writerows(points)
profile_rows=[]
for period,hour,a,b,n,_ in profiles:
    for h,x,y,count in zip(hour,a,b,n):
        profile_rows.append(dict(period=period,hour=float(h),n=int(count),pv_delta_MW=float(x),frequency_deviation_mHz=float(y),included_in_profile_r=bool(count>=10)))
with (HERE/'pv_frequenz_tagsueber_profile.csv').open('w',encoding='utf-8-sig',newline='') as file:
    writer=csv.DictWriter(file,fieldnames=profile_rows[0]);writer.writeheader();writer.writerows(profile_rows)
for item in summaries:
    print(json.dumps(item,ensure_ascii=True),flush=True)

main = [s for s in summaries if s['threshold_MW'] == 500]
report = '''# PV-Änderung und Frequenz während tatsächlicher PV-Erzeugung

Stand: 7. Dezember 2026. Untersuchung der Frequenz selbst (Viertelstundenmittel), separat von ihrer Steigung. Keine zusätzliche Glättung oder Suche nach optimalen Filtern/Zeitverschiebungen.

## Methode

- Deutschlandweite PV-Erzeugung aus `editor/web/public/lokal/solar.json`; Frequenzmittel und 15-Minuten-OLS-Steigungen aus `freq.json`. Juli/Oktober 2025 und Juli 2026: Energy-Charts/Fraunhofer ISE Freiburg. Oktober 2026: eigene Mainz-Messung, 1.–30. Oktober.
- Hauptfilter: PV(t) > 500 MW **und** PV(t+15 min) > 500 MW. Ein reiner Positivfilter reicht nicht: Die PV-Daten enthalten nachts kleine positive Restwerte um 50 MW. 500 MW ist eine feste pragmatische Schwelle für relevante nationale Erzeugung, keine exakte Sonnenaufgangsbestimmung. Kontrollrechnung mit 1000 MW. Beide Quellen werden identisch gefiltert, ausschließlich gültige zeitgleiche Paare.
- PV-Änderung: P(t+15 min) − P(t), zugeordnet zu t; Frequenz: Mittelwert im Block [t,t+15 min). PV sind Viertelstundenaggregate; ihre Differenz ist eine Rampennäherung zwischen benachbarten Aggregaten, keine Messung der PV-Steigung innerhalb eines Blocks.
- Kontrolle der zeitlichen Zuordnung: zentrierte PV-Änderung [P(t+15 min) − P(t−15 min)]/2; dabei müssen alle drei PV-Werte die jeweilige Erzeugungsschwelle überschreiten. Skalierung entspricht weiterhin MW pro 15 min.
- Tagesprofil: je Monat Mittelwert der zeitgleichen gültigen Paare für jede lokale Viertelstundenposition (Europe/Berlin). Nur Positionen mit mindestens zehn beitragenden Tagen werden geplottet und für das Profil-r genutzt. In beiden Kurven stecken dieselben Zeitpunkte. Unterschiedliche Einheiten auf zwei Y-Achsen; feste Skalen über alle Monate, gemeinsame Nulllinie.
- Bereinigung: Von beiden Einzelreihen wird ihr jeweiliger monatlicher Mittelwert an dieser Tagesposition abgezogen. Es wird damit geprüft, ob über die normale Uhrzeitabhängigkeit hinaus noch ein Zusammenhang besteht. Es werden nicht nachweislich sämtliche marktbedingten Rampen entfernt. Der alternative Abzug nur der vier Viertelstundenpositionen innerhalb der Stunde ist ebenfalls in JSON dokumentiert.
- Unsicherheit: 2000 Bootstrap-Stichproben ganzer lokaler Kalendertage, Seed 20261207. Beide Tagesprofile werden in jeder Stichprobe neu geschätzt. Perzentilintervalle berücksichtigen Abhängigkeiten innerhalb eines Tages, setzen jedoch die Austauschbarkeit der Tage voraus; sie sind explorativ und kein Kausalitätsnachweis.

## Frequenzniveau gegenüber PV-Änderung

| Monat | n | r Tagesprofil | r Einzelwerte | r nach Tagesprofilabzug | Bootstrap-95%-Intervall bereinigt |
|---|---:|---:|---:|---:|---|
'''
for s in main:
    ci=s['day_bootstrap']['clean_r_95pct']
    report+=f"| {s['period']} | {s['n']} | {fmt(s['r_profile'])} | {fmt(s['r_individual'])} | {fmt(s['r_without_daily_profile'])} | {fmt(ci[0])} bis {fmt(ci[1])} |\n"
report+='''
![Mittlere Tagesprofile](pv_frequenz_tagesprofile.png)

![Einzelne Viertelstunden vor und nach Bereinigung](pv_frequenz_korrelationen.png)

Die Ähnlichkeit ist auch in der Korrelation der Einzelwerte vorhanden, aber überwiegend durch den gemeinsamen Tagesverlauf getragen. Im Juli verschwindet der Zusammenhang nach Tagesprofilabzug praktisch. Im Oktober bleibt ein schwacher positiver Rest. Die Bootstrap-Intervalle umfassen im Juli null, im Oktober knapp nicht; daraus folgt weder ein starker noch ein ursächlicher PV-Effekt.

## Robustheit und Abgrenzung zur Frequenzsteigung

| Monat | Bereinigtes r: PV > 1000 MW | Bereinigtes r: zentrierte PV-Änderung, > 500 MW | r PV-Änderung ↔ Frequenzsteigung | Dasselbe nach Tagesprofilabzug |
|---|---:|---:|---:|---:|
'''
for s in main:
    check=next(c for c in summaries if c['period']==s['period'] and c['threshold_MW']==1000)
    report+=f"| {s['period']} | {fmt(check['r_without_daily_profile'])} | {fmt(s['r_centered_without_daily_profile'])} | {fmt(s['r_vs_frequency_slope'])} | {fmt(s['r_vs_frequency_slope_without_daily_profile'])} |\n"
report+='''
Das Ergebnis für das Frequenzniveau ändert sich durch die beiden Kontrollrechnungen qualitativ nicht. Die deutlich höheren Rohkorrelationen von PV-Änderung mit **Frequenzsteigung** betreffen eine andere Größe; auch sie fallen nach Tagesprofilabzug deutlich ab.

Die zulässigen Viertelstunden reichen über den Monat insgesamt im Juli ungefähr von 05:30 bis 20:45, im Oktober von 07:15 bis 18:15 Ortszeit; das sind keine täglich identischen Grenzen. Tage und Viertelstunden werden anhand ihrer tatsächlichen Erzeugung ausgewählt. Randpositionen mit wenigen Tagen stehen in der CSV, sind aber aus Tagesprofilplot und Profil-r ausgeschlossen.

## Reproduktion und Dateien

` .\\.venv\\Scripts\\python.exe analysis/vergleichskorrelationen/pv_frequenz_tagsueber.py ` aus dem Projektverzeichnis (NumPy, Matplotlib, IANA-Zeitzonen).

- `pv_frequenz_tagsueber.json`: Kennzahlen beider Schwellen, Zuordnungskontrolle, Bootstrap und Vergleich mit Frequenzsteigung.
- `pv_frequenz_tagsueber_punkte.csv`: Alle Einzelpunkte des 500-MW-Filters vor und nach Bereinigung.
- `pv_frequenz_tagsueber_profile.csv`: Tagesprofilmittel und Zahl beitragender Tage je Position.
- Beide Figuren als PNG und SVG. Die Rechenwerte bleiben ungerundet; angezeigte Zahlen haben fünf signifikante Stellen.
'''
(HERE/'PV_FREQUENZ_TAGSUEBER.md').write_text(report,encoding='utf-8')
