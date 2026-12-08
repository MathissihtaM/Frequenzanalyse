"""Readable report and the Belgian metric comparison; saved calculations only."""
from pathlib import Path
import json,gzip,csv
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter
HERE=Path(__file__).resolve().parent
def read(name):return json.loads((HERE/(name+'.json')).read_text(encoding='utf-8'))
P=read('primaer_fluss');Q=read('partial');C=read('kontrollen');F=read('fluss_pruefung');A=read('provenienz')
with gzip.open(HERE/'alle_ergebnisse.csv.gz','rt',encoding='utf-8-sig') as file:R=list(csv.DictReader(file))
fmt=lambda v:'nicht auswertbar' if v is None else format(float(v),'.5g').replace('.',',')
def get(site,mk,mo,nk,no):return next((r for r in R if (r['site'],r['market'],r['market_op'],r['network'],r['network_op'])==(site,mk,mo,nk,no)),None)
def primary(site,key,op):return next(r for r in P if (r['site'],r['network'],r['market_op'])==(site,key,op))
def interval(v):return '['+'; '.join(fmt(x) for x in v)+']'
lines=['# Belgien, physischer DE–BE-Fluss und Leistungsharmonische','',
    '**Der physische DE–BE-Fluss liefert keinen starken bereinigten Zusammenhang mit den gemessenen Harmonischen.** '
    'Weder das Vorzeichen noch der Absolutbetrag stützen in diesen beiden Kampagnen eine starke gleichzeitige Fluss–Harmonik-Beziehung. '
    'Einige belgische Preis- und Erzeugungsgrößen sind deutlich stärker korreliert. '
    'Ihre Beziehung wird nicht durch den direkten DE–BE-Fluss allein erklärt.','',
    '**Ein pauschales „Belgien wirkt in Bonn stärker als in Mainz“ ist nicht belegt.** '
    'Bestimmte belgische Preise und Erzeugungsgrößen sind in Bonn auffälliger. Beim direkten Fluss bleibt dagegen auch in Bonn nur wenig übrig. '
    'Mainz wurde im Oktober, Bonn im November gemessen: Messort und Zeitraum sind nicht voneinander trennbar.','',
    '## Daten, Vorzeichen und Abgrenzung','',
    'Primärquelle ist [Elia ODS026](https://opendata.elia.be/explore/dataset/ods026/), physische Flüsse nach einzelnen Nachbarländern. '
    'Elia zählt Exporte **aus Belgien** positiv. Für diese Analyse wird der Deutschland-Wert negiert: **positiv = DE→BE, negativ = BE→DE**. '
    'Der Betrag ist |P_DE→BE|, unabhängig von der Richtung. Luxemburg ist eine eigene Grenzreihe und wird nicht in den Deutschland-Fluss hineingerechnet. '
    'Es werden gemessene physische Intervallmittel, keine Handelsschedules, verwendet.','',
    '| Kampagne | Zeitraum | 15-Minuten-Werte je Grenze | DE→BE | BE→DE |','|---|---|---:|---:|---:|']
for site,period in [('Mainz','1.–30. Oktober 2026 laut Import'),('Bonn','9.–15. November 2026')]:
    z=F[site];lines.append('| '+' | '.join([site,period,str(z['expected_quarters']),str(z['import_to_BE_quarters']),str(z['export_from_BE_quarters'])])+' |')
lines+=['','Die Deutschland-Grenzreihe wird gegen den Betrag der separat gemessenen ALEGrO-Leitung in '
    '[Elia ODS124](https://opendata.elia.be/explore/dataset/ods124/) geprüft: Betragskorrelation Mainz '+fmt(F['Mainz']['alegro_magnitude_comparison']['r'])+
    ', Bonn '+fmt(F['Bonn']['alegro_magnitude_comparison']['r'])+'. '
    'Die mittleren absoluten Abweichungen betragen '+fmt(F['Mainz']['alegro_magnitude_comparison']['mean_abs_difference_MW'])+' MW und '+fmt(F['Bonn']['alegro_magnitude_comparison']['mean_abs_difference_MW'])+
    ' MW. Die beiden Publikationen sind eine Konsistenzkontrolle, keine nachgewiesen unabhängige Messkette.','',
    'Hn sind **signierte Leistungsharmonische L1N in Prozent**, keine nachgewiesenen Spannungs-/Stromharmonischen. '
    'Der primäre Ortsvergleich verwendet |Hn|, damit die gegensätzliche Fluss-/Normierungsrichtung der Messungen das Vorzeichen nicht künstlich dreht. '
    'H1 ist je Messort konstant −100/+100 und ausgeschlossen. Konstante bzw. spärliche Kanäle sind nicht als „r = 0“ zu interpretieren. '
    'H5 und H7 sind an beiden Orten sinnvoll vergleichbar. H3 variiert nur in Mainz, H11/H13/H17/H19 nur in Bonn. THD W bleibt ein Exportwert mit ungeklärter Einheit.','',
    '## 1. Hauptfrage: signierter und absoluter DE–BE-Fluss','',
    'Direkte gleichzeitige Viertelstundenwerte, ohne Glättung. „Tagesprofil“ entfernt von BEIDEN Reihen die mittlere lokale Uhrzeitkurve; '
    '„zusätzlich Tagesmittel“ entfernt außerdem das individuelle Niveau jedes Tages (gemeinsame additive Zwei-Wege-Bereinigung bei Lücken). '
    'Das letzte r beantwortet die Frage nach zusätzlichen Schwankungen innerhalb der Tage. '
    'Es kann echte über Tagesniveaus wirkende Zusammenhänge mit entfernen; ein kleiner Rest ist kein Beweis völliger physikalischer Unabhängigkeit.','',
    '| Fluss / Kanal | Ort | r roh | Tagesprofil entfernt | zusätzlich Tagesmittel entfernt | 95%-Tages-Blockbootstrap des letzten r |',
    '|---|---|---:|---:|---:|---|']
for key in ['h5','h7','h11']:
    for op in ['Wert','Betrag']:
        for site in ['Mainz','Bonn']:
            z=next((r for r in P if (r['network'],r['market_op'],r['site'])==(key,op,site)),None)
            if z is None:continue
            label=('DE→BE signiert' if op=='Wert' else 'abs(DE↔BE)')+' ↔ abs('+key.upper()+')'
            lines.append('| '+' | '.join([label,site,fmt(z['r_raw']),fmt(z['r_clock']),fmt(z['r_clean']),interval(z['day_bootstrap_95pct'])])+' |')
lines+=['','Bonn |H7| ist das deutlichste Beispiel einer zunächst auffälligen Flusskorrelation: roh '+fmt(primary('Bonn','h7','Wert')['r_raw'])+
    ', nach Tagesprofilabzug '+fmt(primary('Bonn','h7','Wert')['r_clock'])+', nach zusätzlichem Tagesmittelabzug nur '+fmt(primary('Bonn','h7','Wert')['r_clean'])+
    '. Die stärkere Rohbeziehung wird damit wesentlich von Unterschieden der Tagesniveaus getragen. '
    'Die Korrelation der sieben Bonner Tagesmittel beträgt −0,84591; in Mainz über 30 Tage nur 0,10358. '
    'Das ist ein auffälliger Zusammenhang zwischen Tagen, aber mit nur sieben Bonner Tageswerten kein belastbarer Beleg einer direkten Flusswirkung. '
    'Der Flussbetrag zeigt weder bei H5 noch bei H7 einen starken Zusammenhang.','',
    '![Signierter Fluss und H7 vor/nach Zeitkontrollen](fluss_h7_vor_nach.png)','',
    '![Physischer Fluss und Harmonikbeträge, beide Zeitkontrollen entfernt](fluss_harmonische.png)','',
    '![Gleiche Kanäle an beiden Messorten](fluss_h5_h7.png)','',
    'Auch feste Stundenmittel, einfache Differenzen, Beträge der Flussänderung und genau ein festes Stundenminimum wurden geprüft. '
    'Der größte bereinigte Betrag irgendeines Harmonik–DE-Fluss-Treffers in diesem festen Operatorraster ist kleiner als 0,18. '
    'Für die direkten Flüsse wurden zusätzlich −60/−15/0/+15/+60 Minuten geprüft: auch dort |r| < 0,17. '
    'Positiver Diagnoseversatz bedeutet Fluss NACH Harmonik und darf nicht als Ursache der vorhergehenden Harmonik gelesen werden. '
    'Die nach Flussrichtung getrennten Korrelationen und sämtliche Einzelkanäle stehen in `primaer_fluss.json`.','',
    '## 2. Können Last, Spannung oder belgische Preise den Flussbefund erklären?','',
    'Nach den Zeitkontrollen werden BE-Last, DE-Last und örtliche Spannung als feste lineare Kontrollgrößen berücksichtigt. '
    'Baseline und partielles r werden in `partial.json` jeweils auf identischen Beobachtungen ausgewiesen.','',
    '| Fall | Ausgangswert gleicher Stichprobe | zusätzlich DE-/BE-Last und Spannung | zusätzlich BE-Ausgleichsenergiepreis |','|---|---:|---:|---:|']
for site,key,no in [('Mainz','h5','Betrag'),('Bonn','h5','Betrag'),('Bonn','h11','Mittel 1h')]:
    z=[r for r in Q if (r['site'],r['market'],r['market_op'],r['network'],r['network_op'])==(site,'flow:Germany','Wert',key,no)]
    if len(z)==3:lines.append('| '+' | '.join([site+' · DE→BE ↔ '+key.upper()+' ('+no+')',fmt(z[1]['r_time_control_same_sample']),fmt(z[1]['r_partial']),fmt(z[2]['r_partial'])])+' |')
price=[r for r in Q if r['market']=='BE:balancing_price_A04' and r['site']=='Bonn']
lines+=['','**Umgekehrte Kontrolle des bekannten BE-Preis/H11-Treffers:** Das r beträgt nach Zeitkontrollen '+fmt(price[0]['r_partial'])+
    ', nach Last-/Spannungskontrolle '+fmt(price[1]['r_partial'])+' und nach zusätzlicher Berücksichtigung von DE–BE-Fluss UND Flussbetrag '+fmt(price[2]['r_partial'])+
    '. Der Preis/H11-Zusammenhang ist damit nicht bloß eine lineare Wiederholung dieses direkten Grenzflusses. '
    'Weitere gemeinsame Betriebszustände und örtliche Verbraucher bleiben mögliche Erklärungen; weder Preis noch Fluss sind dadurch als Verursacher identifiziert.','',
    '## 3. Andere belgische Metriken und direkter Ortsvergleich','',
    'Geprüft wurden belgische Last, gemeldete Erzeugungsarten (u. a. Gas, Kernenergie, PV, Wind, Pump-/Speicherwasser), '
    'Day-Ahead- und Ausgleichsenergiepreise, Bilanzsaldo, feste Erzeugungssummen/-anteile sowie die physischen Flüsse an allen fünf BE-Grenzen. '
    'Alle Preise sind EUR/MWh; fehlende Werte werden nicht als null ergänzt. '
    'BE-Erzeugung liegt zum Teil ursprünglich stündlich vor: auf Viertelstunden wiederholte Intervallwerte liefern keine zusätzlichen unabhängigen Messungen.','',
    '| Belgischer Parameter / feste Operatoren | Harmonik | Mainz r bereinigt | Bonn r bereinigt |','|---|---|---:|---:|']
metric_specs=[('BE:gen:B04','Wert','h5','Betrag','Gas · Wert'),
    ('BE:Gas+Kohle+Biomasse/Last','Mittel 1h','h5','Betrag','Gemeldeter Gas/Kohle/Biomasse-Anteil · Mittel 1 h'),
    ('BE:load','Wert','h5','Betrag','Last · Wert'),('BE:load','Wert','h7','Betrag','Last · Wert'),
    ('BE:PV/Last','Wert','h7','Betrag','PV/Last · Wert · beide Seiten 06–20 Uhr'),
    ('BE:price','Mittel 1h','h11','Mittel 1h','Day-Ahead-Preis · Mittel 1 h'),
    ('BE:balancing_price_A04','Minimum 1h','h11','Mittel 1h','Ausgleichsenergiepreis · Minimum 1 h')]
for mk,mo,nk,no,label in metric_specs:
    z=[get(site,mk,mo,nk,no) for site in ['Mainz','Bonn']]
    lines.append('| '+' | '.join([label,nk.upper()+' · '+no]+[fmt(r['r_clean']) if r else 'konstant / nicht auswertbar' for r in z])+' |')
lines+=['','**Lesart:** Gas-/thermische Erzeugungsgrößen haben im Bonner Gesamtabschnitt höhere |r| mit |H5|. '
    'Die Bonner Halbkampagnen sind dabei stark unterschiedlich und können das Vorzeichen wechseln; diese hohe Gesamtzahl ist keine stabile räumliche Kopplung. '
    'Der Tages-Blockbootstrap umfasst in Bonn sowohl beim Gas/|H5|- als auch beim Erzeugungsanteil/|H5|-Treffer null; '
    'die entsprechenden Mainzer Beziehungen sind kleiner, aber über die verfügbaren Tage beständiger. '
    'Bei BE-Last/|H7| ist Bonn nach Zeitkontrollen sogar deutlich schwächer als Mainz. '
    'Der zuvor hohe Bonner Rohwert von ungefähr 0,63 verschwindet nach Abzug der Uhrzeitstruktur. '
    'BE-Preis/H11 lässt sich nicht mit Mainz vergleichen, weil H11 dort konstant ist. '
    'Ein Ortsvergleich nach dem jeweils größten Treffer wäre zusätzlich durch unterschiedliche verfügbare Kanäle verzerrt.','',
    'Die beiden belgischen Ausgleichsenergie-Preisrichtungen A04/A05 sind in diesen Daten identisch und keine unabhängigen Bestätigungen. '
    'Die Erzeugungsanteile sind Meldegrößen/Proxys, keine direkte Messung physischer Trägheit oder Umrichteranteile. '
    'Roh-r, Tagesprofil-r, beide Zeitkontrollen, erste/zweite Hälfte und die Oktoberkontrolle bis 24. Oktober stehen für sämtliche '+str(A['comparisons'])+' Kombinationen in `alle_ergebnisse.csv.gz`.','',
    '## 4. Robustheit und Grenzen','',
    '500 Tages-Blockbootstrap-Wiederholungen für direkte Flussfälle und ausgewählte belgische Metriken, beide Zeitkontrollen pro Wiederholung neu angepasst. '
    'Bonn umfasst nur sieben Tage; breite Intervalle sind zu erwarten. Die Intervalle korrigieren nicht für die Auswahl nach einer breiten Suche oder mehrtägige Autokorrelation. '
    'Mainz wurde außerdem in vier getrennte Sieben-Kalendertage-Blöcke zerlegt (`kontrollen.json`), damit die längere Messdauer nicht als stärkere Evidenz eines Ortsunterschieds missverstanden wird. '
    'Direkte Flusskorrelationen sind unabhängig mit gemeinsamer OLS-Regression auf Uhrzeit- und Tages-Dummies rekonstruiert.','',
    'Der Mainzer Gerätezeitbezug wurde mit festem UTC+02 importiert; nach der Zeitumstellung am 25. Oktober ist die Zuordnung zur tatsächlichen Ortszeit ungeklärt. '
    'Die Sensitivitätswerte bis einschließlich 24. Oktober stehen im Ergebnisdatensatz. '
    'Die Analyse misst statistische Beziehungen lokaler Leistungsharmonischer, keine aus Belgien einlaufenden Spannungsoberwellen und keine kausale Fernwirkung.','',
    '## Dateien und Reproduktion','',
    '- `abrufen.py`: öffentliche Elia-Daten herunterladen; `abruf_provenienz.json` dokumentiert URLs, Richtung und Dateihashes.',
    '- `auswerten.py`: vollständige Berechnung. `--reuse-bootstrap` übernimmt bereits berechnete Intervalle nur bei identischen Eingangshashes und identischen Punktwerten.',
    '- `kontrollen.py`: unabhängige OLS-Prüfung, gezielte Intervalle und Mainzer Sieben-Tage-Blöcke.',
    '- `bericht.py`: Bericht und Grafik aus gespeicherten Ergebnissen.',
    '- `primaer_fluss.json`, `ortsvergleich.json`, `partial.json`, `zeitversatz.json`, `staerkste_metriken.json`: Detailwerte.',
    '- `provenienz.json`: Quellenhashes und exakte Methodik; `kanalqualitaet.json`: ausgeschlossene/konstante Kanäle.','',
    'Ab Projektwurzel mit vorhandener `.venv\\Scripts\\python.exe`, NumPy und Matplotlib; `OPENBLAS_NUM_THREADS=1` empfohlen. '
    'Alle neu verwendeten Flussdaten werden komprimiert mitgeliefert. Die normierten belgischen Marktdaten liegen bereits versioniert unter `analysis/breite_suche/harmonische/marktdaten.json.gz`.']
(HERE/'BERICHT.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')

# Common-channel summary: avoid selecting different harmonics to compare sites.
specs=metric_specs[:5];fig,ax=plt.subplots(figsize=(11,4.7),layout='constrained')
matrix=np.array([[float(get(site,mk,mo,nk,no)['r_clean']) for site in ['Mainz','Bonn']] for mk,mo,nk,no,label in specs])
im=ax.imshow(matrix,cmap='RdBu_r',vmin=-.6,vmax=.6,aspect='auto')
ax.set_yticks(range(len(specs)),[label+' ↔ |'+nk.upper()+'|' for mk,mo,nk,no,label in specs],fontsize=9)
ax.set_xticks([0,1],['Mainz · Oktober','Bonn · November'])
for (i,j),v in np.ndenumerate(matrix):ax.text(j,i,fmt(v),ha='center',va='center',fontsize=11,color='white' if abs(v)>.4 else '#222')
fig.colorbar(im,ax=ax,label='Pearson-r · Tagesprofil und Tagesmittel entfernt',format=FuncFormatter(lambda x,p:fmt(x)))
fig.suptitle('Belgische Metriken · gleiche Harmonikkanäle an beiden Orten',ha='left',x=.01,fontsize=14)
fig.savefig(HERE/'belgische_metriken.png',dpi=180);plt.close(fig)

# Raw versus within-date variation makes the different statistical questions visible.
from datetime import datetime
from zoneinfo import ZoneInfo
epoch=lambda s:int(datetime.fromisoformat(s).timestamp())
fig,axes=plt.subplots(2,2,figsize=(11,7),layout='constrained')
for row,(site,filekey,start,end) in enumerate(A['periods']):
    ts=np.arange(epoch(start),epoch(end),900)
    flowrows=json.loads(gzip.decompress((HERE/(filekey+'_grenzen.json.gz')).read_bytes()))
    flow={epoch(z['datetime']):-z['physicalflowatborder'] for z in flowrows if z['controlarea']=='Germany'}
    h=json.loads((HERE.parents[1]/'editor/web/public/lokal/h7.json').read_text(encoding='utf-8'))['data'];h={epoch(t):abs(v) for t,v in h.items()}
    x=np.array([flow[int(t)] for t in ts]);y=np.array([h[int(t)] for t in ts])
    local=[datetime.fromtimestamp(int(t),ZoneInfo('Europe/Berlin')) for t in ts]
    s=np.array([z.hour*4+z.minute//15 for z in local]);_,d=np.unique([z.date().toordinal() for z in local],return_inverse=True)
    def clean(a):
        a=a.copy()
        for _ in range(60):
            prev=a.copy()
            for g in [s,d]:a-=np.bincount(g,weights=a)[g]/np.bincount(g)[g]
            if max(abs(a-prev))<1e-10:break
        return a
    for col,(a,b,subtitle) in enumerate([(x,y,'roh'),(clean(x),clean(y),'Tagesprofil und Tagesmittel entfernt')]):
        ax=axes[row,col];rr=float(np.corrcoef(a,b)[0,1]);ax.hexbin(a,b,gridsize=35,cmap='Blues',mincnt=1,linewidths=0)
        m,c=np.polyfit(a,b,1);ends=np.array([min(a),max(a)]);ax.plot(ends,m*ends+c,color='#9d593c',lw=1.5)
        ax.set_title(site+' · '+subtitle+'\nr = '+fmt(rr),loc='left',fontsize=10)
        ax.set_xlabel('DE→BE-Fluss (MW)'+(' · bereinigt' if col else ''),fontsize=8)
        ax.set_ylabel('|H7| (%)'+(' · bereinigt' if col else ''),fontsize=8)
        ax.xaxis.set_major_formatter(FuncFormatter(lambda x,p:fmt(x)));ax.yaxis.set_major_formatter(FuncFormatter(lambda x,p:fmt(x)))
        ax.spines[['top','right']].set_visible(False)
fig.suptitle('DE→BE-Fluss und H7 · Rohbeziehung und zusätzliche Schwankungen innerhalb der Tage',x=.01,ha='left',fontsize=12)
fig.savefig(HERE/'fluss_h7_vor_nach.png',dpi=180);plt.close(fig)
print('Detailed report and common-channel comparison written.')
