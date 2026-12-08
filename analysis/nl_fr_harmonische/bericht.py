"""BE H11 generation answer and equivalent detailed NL/FR country reports."""
from pathlib import Path
import json,gzip,csv
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1]
def read(path):return json.loads(path.read_text(encoding='utf-8'))
fmt=lambda v:'nicht auswertbar' if v is None else format(float(v),'.5g').replace('.',',')
def ci(v):return '['+'; '.join(fmt(x) for x in v)+']'
H=read(HERE/'h11_ergebnisse.json');HC=read(HERE/'h11_gepruefte_erzeugung.json')
M=read(HERE/'grenzfluss_mehrfachkontrolle.json')['rows']
DATA={};PRIMARY={};PARTIAL={}
for country in ['BE','NL','FR']:
    folder=ROOT/'analysis/belgien_harmonische' if country=='BE' else HERE/country
    with gzip.open(folder/'alle_ergebnisse.csv.gz','rt',encoding='utf-8-sig') as file:DATA[country]=list(csv.DictReader(file))
    PRIMARY[country]=read(folder/'primaer_fluss.json');PARTIAL[country]=read(folder/'partial.json')
def get(c,site,mk,mo,nk,no):return next((r for r in DATA[c] if (r['site'],r['market'],r['market_op'],r['network'],r['network_op'])==(site,mk,mo,nk,no)),None)
def primary(c,site,nk,op):return next((r for r in PRIMARY[c] if (r['site'],r['network'],r['market_op'])==(site,nk,op)),None)

lines=['# H11: Erzeugung oder Preis? Vergleich Belgien, Niederlande und Frankreich','',
    '**H11 hängt in der Bonner Woche auch mit Erzeugungsarten zusammen, nicht nur mit Preisen.** '
    'Die Erzeugungsbeziehungen sind meist schwächer; nach zusätzlicher Berücksichtigung von Preisen, Last und Spannung werden sie nochmals kleiner. '
    'Die physische Flussanalyse für NL und FR wurde mit denselben festen Verfahren wie für BE wiederholt.','',
    '## 1. H11 und belgische Erzeugung','',
    'H11 ist nur in Bonn variabel. In Mainz ist dieser Exportkanal konstant null und damit nicht korrelierbar. '
    'Die Tabelle verwendet einheitlich ein festes Stundenmittel auf beiden Seiten (vier vollständige Viertelstunden). '
    'Bei PV sind beide Ausgaben auf 06–20 Uhr begrenzt. Roh-r, Uhrzeitkontrolle und zusätzliche Tagesmittelkontrolle beantworten unterschiedliche Fragen.','',
    '| Belgische Erzeugung | n | roh | Tagesprofil entfernt | zusätzlich Tagesmittel entfernt | erste / zweite Hälfte, beide Kontrollen |',
    '|---|---:|---:|---:|---:|---|']
be=[r for r in H if r['country']=='BE' and ':gen:' in r['market'] and (r['market_op'],r['network_op'])==('Mittel 1h','Mittel 1h')]
be.sort(key=lambda r:abs(r['r_clean']),reverse=True)
for r in be:lines.append('| '+' | '.join([r['label'].replace('BE · ',''),str(r['n']),fmt(r['r_raw']),fmt(r['r_clock']),fmt(r['r_clean']),' / '.join(fmt(v) for v in r['r_halves'])])+' |')
lines+=['','Am überzeugendsten innerhalb dieser kurzen Kampagne ist **Abfallerzeugung**: r = −0,32676, '
    'gleiche Richtung in beiden Hälften; 95%-Tages-Blockbootstrap '+ci(next(r for r in HC if r['market']=='BE:gen:B17')['day_bootstrap_95pct'])+'. '
    'Onshore-Wind ist moderat negativ, sein Tagesbootstrap umfasst aber null. '
    'Die Ölerzeugung hat zwar einen höheren positiven Gesamtwert, wechselt jedoch zwischen den Hälften das Vorzeichen. '
    'Pumpspeicher werden nur auf einem kleinen gemeinsamen Zeitabschnitt ausgewertet; fehlende Meldungen sind keine Nullen. '
    'Gas ist ein gutes Beispiel gemeinsamer Tagesniveaus: roh 0,55949, nach beiden Zeitkontrollen nur 0,12079.','',
    '## 2. Dieselbe H11-Generation-Prüfung für NL und FR','',
    '| Land / Erzeugung | beide Zeitkontrollen | 95%-Tagesbootstrap | zusätzlich Landespreise, DE-/Landeslast und lokale Spannung |',
    '|---|---:|---|---:|']
for r in HC:lines.append('| '+' | '.join([r['label'],fmt(r['r_clean']),ci(r['day_bootstrap_95pct']),fmt(r.get('r_partial_prices_load_voltage'))])+' |')
lines+=['','**NL:** Steinkohle ist unter den einheitlichen Stundenmittel-Erzeugungstests der führende H11-Kandidat. '
    '**FR:** Speicherwasser liefert den höchsten Gesamtwert, bleibt aber in den zwei getrennten Hälften nicht gleichgerichtet. '
    'Kernenergie ist mit 0,35921 kleiner, jedoch in beiden Hälften positiv. '
    'Nach den zusätzlichen Preis-/Last-/Spannungskontrollen verbleiben aus allen drei Ländern nur kleinere bedingte Erzeugungsbeziehungen. '
    'Das beweist weder einen Preis als Ursache noch die Abwesenheit echter Erzeugungseffekte: Die Kontrollgrößen können gemeinsame reale Prozesse mit entfernen.','',
    '## 3. H11 und Preise: identische Operatoren über alle drei Länder','',
    '| Preis / Operatoren | BE | NL | FR |','|---|---:|---:|---:|']
for mk,mo,no,label in [('price','Mittel 1h','Mittel 1h','Day-Ahead: beide Mittel 1 h'),
    ('balancing_price_A04','Mittel 1h','Mittel 1h','Ausgleichsenergie: beide Mittel 1 h'),
    ('balancing_price_A04','Minimum 1h','Mittel 1h','Ausgleichsenergie Minimum 1 h ↔ H11 Mittel 1 h')]:
    z=[get(c,'Bonn',c+':'+mk,mo,'h11',no) for c in ['BE','NL','FR']]
    lines.append('| '+label+' | '+' | '.join(fmt(r['r_clean']) if r else 'nicht auswertbar' for r in z)+' |')
lines+=['','Bei NL ist der hohe Ausgleichsenergie-Stundenmittelwert zeitlich instabil (zweite Hälfte dreht das Vorzeichen). '
    'FR-Ausgleichsenergie liefert mit dem ursprünglich für BE verwendeten festen Stundenminimum keinen entsprechenden H11-Treffer. '
    'Damit ist die Bonner H11-Reihe nicht pauschal mit jedem Preis oder jeder Erzeugung gekoppelt. '
    'Ähnliche Landespreisbeziehungen sind keine unabhängigen Bestätigungen eines räumlichen Verursachers.','',
    '## 4. Physische DE-Flüsse: Vorzeichen und Absolutbetrag','',
    'Die [ENTSO-E-A11-Flüsse](https://transparencyplatform.zendesk.com/hc/en-us/articles/15727773247124-Query-Response) '
    'wurden für jede Richtung separat abgefragt. Für NL und FR liefert das Deutschland-Gebiet eigene Publikationen; ein DE/LU-Fallback war nicht nötig. '
    'Positive Analysewerte bedeuten DE→NL bzw. DE→FR, negative Werte die Gegenrichtung. '
    '30-/60-Minuten-Intervallmittel anderer Grenzen werden nur innerhalb ihres erklärten Intervalls wiederholt, ohne Lückeninterpolation. '
    'Die Hauptgrenzen mit DE sind ursprünglich viertelstündlich.','',
    '| DE→Land / Kanal | Flussgröße | Mainz r, beide Zeitkontrollen | Bonn r, beide Zeitkontrollen |',
    '|---|---|---:|---:|']
for c in ['BE','NL','FR']:
    for nk in ['h5','h7']:
        for op in ['Wert','Betrag']:
            z=[primary(c,site,nk,op) for site in ['Mainz','Bonn']]
            lines.append('| DE→'+c+' ↔ abs('+nk.upper()+') | '+('signiert' if op=='Wert' else 'Absolutbetrag')+' | '+' | '.join(fmt(r['r_clean']) for r in z)+' |')
lines+=['','**H5:** Signierte DE→FR- und DE→NL-Flüsse sind in Mainz auffälliger als in Bonn; '
    'für FR bleibt der Mainzer Treffer auch bis einschließlich 24. Oktober bestehen. '
    '**H7:** Bei FR ist dagegen die Bonner Messwoche auffälliger. Es gibt keinen einheitlichen „näher am Nachbarland = stärker“-Befund. '
    'Bei BE und NL sind die Flussbetragsbeziehungen meist klein. Bei FR sind Flussbetrag und Vorzeichen teilweise gekoppelt, '
    'weil die Flussrichtung im Zeitraum häufig dieselbe ist; diese Treffer sind keine unabhängigen Bestätigungen.','',
    '### Bedingung auf weitere Grenzflüsse','',
    'Zusätzlich wurden die beiden jeweils anderen DE-Grenzen, deren Beträge sowie DE-/Landeslast und örtliche Spannung linear berücksichtigt. '
    'Alle Größen sind zuvor um Tagesprofil und individuelle Tagesmittel bereinigt; die Stichproben sind je Vergleich identisch.','',
    '| Signierter Grenzfluss ↔ Harmonikbetrag | Mainz vorher / zusätzlich bedingt | Bonn vorher / zusätzlich bedingt |',
    '|---|---|---|']
for c in ['BE','NL','FR']:
    for nk in ['h5','h7']:
        z=[next(r for r in M if (r['site'],r['country'],r['network'])==(site,c,nk)) for site in ['Mainz','Bonn']]
        lines.append('| DE→'+c+' ↔ abs('+nk.upper()+') | '+' | '.join(fmt(r['r_clock_day'])+' / '+fmt(r['r_partial_other_borders_load_voltage']) for r in z)+' |')
lines+=['','Ein Teil der Mainzer NL-/BE-Flussbeziehungen wird von gemeinsamen Last-/Flussmustern getragen. '
    'Der FR/H5-Zusammenhang bleibt nach dieser zusätzlichen Bedingung kleiner erhalten. '
    'Die zusätzliche Bedingung kann aber reale gemeinsame Flusspfade entfernen und identifiziert keinen kausalen Herkunftseffekt.','',
    '## 5. Vollständigkeit und Grenzen','',
    'Für NL und FR wurde die BE-Pipeline wiederholt: alle verfügbaren nationalen Erzeugungsarten, Last, Day-Ahead-/Ausgleichsenergiepreise, '
    'Bilanzsaldo, feste Summen/Anteile; alle direkten physischen Nachbarflüsse, Gesamt-/Restimport; '
    'Wert, Betrag, Differenz, Betrag der Differenz, ein einziges fixes Stundenmittel/-minimum; Harmonikwerte/-beträge/-differenzen/-stundenmittel; '
    'Roh-, Uhrzeit- und Tagesmittelkontrolle, getrennte Hälften und Mainzer Sensitivität bis 24. Oktober; '
    '500 Tages-Blockbootstrap-Replikate und Tages-Auslasskontrollen für die direkten DE-Flussfälle; '
    'Flussrichtungsgruppen, feste Diagnoseversätze −60/−15/0/+15/+60 Minuten; '
    'Last-/Spannungs-/Preis-/Fluss-Partialkontrollen, gleich lange Mainzer Wochenblöcke und unabhängige OLS-Nachrechnung.','',
    'Die Daten enthalten signierte Leistungsharmonische L1N, keine nachgewiesenen Spannungs-/Stromharmonischen. '
    'H1 und konstante/spärliche Kanäle sind ausgeschlossen. H11 nur Bonn; Mainz Oktober und Bonn November sind nicht gleichzeitig gemessen. '
    'Messort und Jahreszeit sind nicht zu trennen. Sieben Tage Bonn, überlappende Fenster, viele verwandte Varianten und Auswahlverzerrung '
    'begrenzen die Aussagekraft; Bootstrap korrigiert die Suche und mehrtägige Autokorrelation nicht. '
    'Ein zusätzlicher Tagesmittelabzug kann auch reale Tagesniveau-Effekte entfernen; ein kleiner Rest beweist keine vollständige Unabhängigkeit.','',
    '## Dateien','',
    '- [NL: Einzelbericht](NL/BERICHT.md), [Flussgrafik](NL/fluss_harmonische.png).',
    '- [FR: Einzelbericht](FR/BERICHT.md), [Flussgrafik](FR/fluss_harmonische.png).',
    '- `h11_ergebnisse.json`: alle festen Erzeugungs-/Preisrezepte und Kontrollen; `h11_gepruefte_erzeugung.json`: gezielte Tagesintervalle und unabhängige OLS-Prüfung.',
    '- `quellen/`: normalisierte A11-Richtungsreihen ohne API-Schlüssel, mit sicheren Abfrageparametern und nativer Auflösung.',
    '- `NL/` und `FR/`: vollständige komprimierte Ergebnistabellen, primäre Flussfälle, Richtungskontrollen, Partialmodelle, zeitliche Diagnose und Quellenhashes.',
    '- `grenzfluss_kreuzpruefung.json`: Konsistenz gegen die schon vorhandene Elia-Publikation der jeweiligen gemeinsamen BE-Grenze; kein unabhängiger Zählernachweis für die DE-Grenze.',
    '- `abrufen.py`, `vorbereiten.py`, `h11_erzeugung.py`, `grenzfluss_kontrolle.py`, Länder-`auswerten.py`/`kontrollen.py`, `bericht.py`: reproduzierbare Rechnungen.','',
    'Bestehende `.venv\\Scripts\\python.exe`, NumPy und Matplotlib; `OPENBLAS_NUM_THREADS=1`. '
    'Alle neuen normalisierten Flussdaten werden komprimiert mitgeliefert. Der ENTSO-E-Schlüssel wird nur für neue Abrufe benötigt und bleibt ausschließlich im Speicher.']
(HERE/'BERICHT.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')

for c in ['NL','FR']:
    folder=HERE/c;A=read(folder/'provenienz.json');F=read(folder/'fluss_pruefung.json')
    countrylines=['# '+c+': Marktdaten und physische Flüsse gegen lokale Harmonische','',
        str(A['comparisons'])+' Quell-/Operator-/Kampagnenberechnungen; dieselben festen Methoden wie in der BE-Untersuchung. '
        'Alle Zahlen sind explorativ. Messort (Mainz/Bonn) und Messmonat (Oktober/November) sind nicht getrennt identifizierbar.','',
        '## Primäre DE-Grenze: rohe und bereinigte Zusammenhänge','',
        'Positiv = DE→'+c+'. Harmonikbetrag abs(Hn). Beide Reihen erhalten identische Zeitkontrollen; direkte gleichzeitige Werte ohne Glättung.','',
        '| Kanal | Flussgröße | Ort | n | roh | Tagesprofil entfernt | zusätzlich Tagesmittel entfernt | Tagesbootstrap 95 % |',
        '|---|---|---|---:|---:|---:|---:|---|']
    for r in PRIMARY[c]:
        countrylines.append('| '+' | '.join([r['network'].upper(),r['market_op'],r['site'],str(r['n']),fmt(r['r_raw']),fmt(r['r_clock']),fmt(r['r_clean']),ci(r['day_bootstrap_95pct'])])+' |')
    countrylines+=['','![Physische DE-Grenzflüsse und Harmonikbeträge](fluss_harmonische.png)','',
        '## Andere Landesmetriken: dieselben vergleichbaren Kanäle','',
        '| Landesmetrik | Marktoperator | Harmonik | Netzoperator | Mainz | Bonn |','|---|---|---|---|---:|---:|']
    specs=[(c+':load','Wert','h5','Betrag'),(c+':load','Wert','h7','Betrag'),
        (c+':gen:B04','Wert','h5','Betrag'),(c+':Wind','Wert','h7','Betrag'),
        (c+':PV/Last','Wert','h7','Betrag'),(c+':Gas+Kohle+Biomasse/Last','Mittel 1h','h5','Betrag'),
        (c+':price','Mittel 1h','h11','Mittel 1h'),(c+':balancing_price_A04','Minimum 1h','h11','Mittel 1h')]
    for mk,mo,nk,no in specs:
        z=[get(c,site,mk,mo,nk,no) for site in ['Mainz','Bonn']]
        countrylines.append('| '+' | '.join([A['labels'].get(mk,mk),mo,nk.upper(),no]+[fmt(r['r_clean']) if r else 'nicht auswertbar' for r in z])+' |')
    countrylines+=['','## Partialkontrolle des Preis/H11-Falls','',
        '| Zusatzkontrollen (nach Tagesprofil und Tagesmitteln) | n | Ausgangswert gleiche Stichprobe | partielles r |','|---|---:|---:|---:|']
    for r in PARTIAL[c]:
        if r['market']!=c+':balancing_price_A04':continue
        countrylines.append('| '+' | '.join([', '.join(r['controls']) or 'keine',str(r['n']),fmt(r['r_time_control_same_sample']),fmt(r['r_partial'])])+' |')
    countrylines+=['','## Erzeugungsarten gegen H11','',
        '| Erzeugungsart, beide Mittel 1 h | n | roh | beide Zeitkontrollen | erste / zweite Hälfte | zusätzlich Preis, Last und Spannung |',
        '|---|---:|---:|---:|---|---:|']
    gens=[r for r in H if r['country']==c and ':gen:' in r['market'] and r['market_op']==r['network_op']=='Mittel 1h']
    for r in sorted(gens,key=lambda x:abs(x['r_clean']),reverse=True):
        countrylines.append('| '+' | '.join([r['label'],str(r['n']),fmt(r['r_raw']),fmt(r['r_clean']),' / '.join(fmt(v) for v in r['r_halves']),fmt(r.get('r_partial_prices_load_voltage'))])+' |')
    countrylines+=['','## Weitere Kontrollen, Grenzen und Reproduktion','',
        '`ortsvergleich.json`: gemeinsame H5/H7/THD-Kanäle. `zeitversatz.json`: feste fünf Versätze und eindeutige Lagdefinition '
        '(positiv = Fluss NACH Harmonik). `primaer_fluss.json`: zusätzlich Richtungstrennung und Tages-Auslassbereiche. '
        '`partial.json`: weitere feste Fluss-/Last-/Spannungs-/Preismodelle mit identischen Ausgangsstichproben. '
        '`kontrollen.json`: unabhängige gemeinsame OLS auf Tages-/Uhrzeit-Dummies, Mainzer Sieben-Tage-Blöcke und gezielte Erzeugungs-/Preisintervalle. '
        '`staerkste_metriken.json`: die größten unterschiedlichen Gesamtabschnittswerte, einschließlich zeitlich instabiler Fälle. '
        '`alle_ergebnisse.csv.gz`: sämtliche Quell-/Operatorpaare mit Halbkampagnen- und Vor-DST-Diagnostik.','',
        'Ursprüngliche Flussauflösungen und Lücken stehen in `fluss_quellen.json`. Die DE-Grenze ist viertelstündlich; einzelne weitere Grenzen sind stündlich, '
        'dort werden nur deklarierte Intervallmittel wiederholt. Kein Überbrücken von Lücken oder Nullergänzen fehlender Meldungen. '
        'PV-haltige Quellen auf beiden Ausgaben 06–20 Uhr. Hn sind signierte Leistungsharmonische; primär wird ihr Betrag verglichen. '
        'Konstante/spärliche Kanäle nicht korrelierbar; H11 in Mainz konstant. Keine kausale Herkunftsaussage. '
        'Bonner Intervalle beruhen auf sieben Kalendertagen; Mehrfachsuche und mehrtägige Abhängigkeit bleiben offen. '
        'Mainzer Zeitbezug nach der Umstellung am 25. Oktober ungeklärt; separate Sensitivität bis 24. Oktober ist ausgewiesen.','',
        'Reproduktion ab Projektwurzel mit vorhandener `.venv\\Scripts\\python.exe`: '
        '`analysis/nl_fr_harmonische/'+c+'/auswerten.py`, danach `kontrollen.py` in demselben Ordner. '
        'Alle Daten sind lokal; nur `../abrufen.py` benötigt den vorhandenen ENTSO-E-Zugang. [Länderüberblick](../BERICHT.md).']
    (folder/'BERICHT.md').write_text('\n'.join(countrylines)+'\n',encoding='utf-8')

# Comparable H11 generation recipes, with the selection/half stability visible.
chosen=[next(r for r in H if r['market']==k and r['market_op']==r['network_op']=='Mittel 1h') for k in ['BE:gen:B17','BE:gen:B19','NL:gen:B05','FR:gen:B12','FR:gen:B14']]
fig,ax=plt.subplots(figsize=(10,4.2),layout='constrained')
values=[r['r_clean'] for r in chosen];ax.barh(range(len(chosen)),values,color=['#577f91' if v>=0 else '#ae715b' for v in values])
ax.set_yticks(range(len(chosen)),[r['label']+(' · Halbzeiten instabil' if not all(v is not None and v*r['r_clean']>0 for v in r['r_halves']) else '') for r in chosen]);ax.invert_yaxis();ax.axvline(0,color='#777',lw=.8)
for i,v in enumerate(values):ax.text(v+(.012 if v>=0 else -.012),i,fmt(v),ha='left' if v>=0 else 'right',va='center',fontsize=10)
ax.set_xlim(-.52,.62);ax.xaxis.set_major_formatter(FuncFormatter(lambda x,p:fmt(x)));ax.spines[['top','right']].set_visible(False)
ax.set_xlabel('Pearson-r · Tagesprofil und individuelle Tagesmittel beider Reihen entfernt')
ax.set_title('Erzeugungsarten und H11 · Bonn, sieben Tage · beide Seiten Mittel 1 h',loc='left',fontsize=13)
fig.savefig(HERE/'h11_erzeugung.png',dpi=180);plt.close(fig)
print('BE H11 overview and detailed NL/FR reports written.')
