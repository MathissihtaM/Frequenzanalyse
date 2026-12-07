"""Combine independently screened branches; no additional pair selection sweep."""
from pathlib import Path
import json,gzip,csv,hashlib
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter

HERE=Path(__file__).resolve().parent
def read(path):return json.loads((HERE/path).read_text(encoding='utf-8'))
fmt=lambda v:format(v,'.5g').replace('.',',')
fq=read('frequenz/provenienz.json');cq=read('laenderfrequenz/provenienz.json')
hq=read('harmonische/provenienz.json');nq=read('netz/pruefung.json')
counts={'Frequenz gegen DE/CE':fq['calculations'],
    'Frequenz gegen einzelne europäische Meldegebiete':cq['calculations'],
    'Harmonische/THD/Spannung gegen DE/NL/BE/FR':hq['calculations'],
    'Netzdaten untereinander':nq['rows']}
nl=read('laenderfrequenz/kontrolle_nl.json')['rows']
fc=read('frequenz/kontrollen.json')
hc=read('harmonische/kontrollen.json')['checked']
harmranking=read('harmonische/ranking.json')
network=read('netz/auswahl.json')
periods=['Juli 2025','Oktober 2025','Juli 2026','Oktober 2026','Bonn November 2026']
nl_level=[next(r for r in nl if r['period']==p and r['frequency']=='Frequenzniveau') for p in periods]
nl_control=[next(r for r in nl if r['period']==p and r['frequency']=='Niveau ohne Stundenrampe') for p in periods]
resid=[next(r for r in fc if r['period']==p and r['name']=='CE Residuallast / rampenfreie Unruhe') for p in periods]
be=next(r for r in hc if r['period']=='Bonn' and r['pair']==['BE:balancing_price_A04','Minimum 1h','h11','Mittel 1h'])
partial=read('harmonische/partial-kontrolle.json')
be_variants={}
with gzip.open(HERE/'harmonische/alle_ergebnisse.csv.gz','rt',encoding='utf-8-sig') as file:
    for r in csv.DictReader(file):
        if r['period']=='Bonn' and r['market']=='BE:balancing_price_A04' and r['network']=='h11' and r['market_op']==r['network_op']:
            be_variants[r['market_op']]=float(r['r_within_day'])
load_h7=next(r for r in harmranking if r['pair']==['DE_LU:load','Wert','h7','Betrag'])
pv_h3=next(r for r in hc if r['period']=='Mainz' and r['pair']==['DE_LU:gen:B16','Maximum 1h','h3','Wert'])
thd5=next(r for r in network if r['pair']==['thd','Wert','h5','Betrag'])
thd7=next(r for r in network if r['pair']==['thd','Wert','h7','Betrag'])
summary=dict(calculations_by_branch=counts,total=sum(counts.values()),
    harmonic_market_scope=['DE','NL','BE','FR'],excluded_regions=['Turkey','Ukraine','North Africa'],
    no_market_market_correlations=True,frequency_slopes_used=False,
    nl_balance_frequency=nl_level,nl_balance_frequency_without_hourly_ramp=nl_control,
    ce_residual_change_ramp_free_unrest=resid,
    belgian_balancing_price_h11_bonn=be,belgian_price_h11_additional_controls=partial,belgian_price_h11_alternative_operators=be_variants,de_load_abs_h7=load_h7,de_pv_h3_mainz=pv_h3,
    related_network_quantities=[thd5,thd7])
(HERE/'zusammenfassung.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')

lines=['# Breite Suche: Netz- und Marktdaten','',
    '**Drei neue Kandidaten sind besonders interessant:** niederländischer Bilanzsaldo gegen Frequenzniveau, '
    'europäische Residuallaständerungen gegen rampenbereinigte Frequenzunruhe in den Herbstzeiträumen, '
    'und belgischer Ausgleichsenergiepreis gegen die lokale H11 in Bonn. '
    'Ihre zeitliche und räumliche Übertragbarkeit unterscheidet sich deutlich.','',
    '## Suchumfang','',
    'Die Suche wurde mit mehreren Subagents und einem zusätzlichen Länderscreening parallel ausgeführt. '
    'Alle Daten stammen aus vorhandenen lokalen Messdaten und ENTSO-E-Caches; keine neuen API-Abfragen. '
    'Es wurden ausschließlich Netz–Markt- bzw. Netz–Netz-Paare untersucht. Keine Markt–Markt-Korrelationen.','',
    '| Zweig | Berechnungen |','|---|---:|']
for k,v in counts.items():lines.append('| '+k+' | '+f'{v:,}'.replace(',','.')+' |')
lines+=['| **Gesamt** | **'+f'{sum(counts.values()):,}'.replace(',','.')+'** |','',
    'Diese Zahlen umfassen verwandte Operatorvarianten, Monate und teilweise fünf vorab festgelegte Zeitversätze; '
    'es sind keine unabhängigen Hypothesen oder Bestätigungen. Harmonische wurden nur gegen die Marktgebiete **DE, NL, BE und FR** geprüft. '
    'Die Harmonischen selbst stammen aus Mainz und Bonn, nicht aus vier nationalen Messnetzen. '
    'Die zusätzliche Frequenzsuche umfasst die einzelnen europäischen Meldegebiete; Türkei, Ukraine und Nordafrika bleiben ausgeschlossen.','',
    'Frequenz: Juli/Oktober 2025 und Juli/Oktober 2026, dazu Bonn 9.–15. November als kurze Zusatzkontrolle. '
    'Harmonische: Mainz Oktober und Bonn November getrennt; die beiden kurzen Reihen sind keine zusätzlichen unabhängigen Replikationsmonate. '
    'Feste Stundenfenster statt systematischer numerischer Fensteroptimierung. Keine Viertelstunden-/Stunden-Steigungsoperatoren. '
    'Marktdifferenzen vergleichen benachbarte Intervallwerte. PV-haltige Paare werden auf BEIDEN Seiten auf 06:00–20:00 Europe/Berlin beschränkt. '
    'Keine Interpolation fehlender Werte.','',
    '## 1. Niederländischer Bilanzsaldo und Frequenz','',
    'Das ist der beständigste neu gefundene nationale Frequenzkandidat. Bilanzsaldo: ENTSO-E A86/A19, Defizit positiv. '
    'Gleichzeitige Intervallwerte, keine Optimierung eines Zeitversatzes. Frequenz aus allen 15 vorhandenen Minutenmitteln je Viertelstunde.','',
    '| Kontrolle | Jul 25 | Okt 25 | Jul 26 | Okt 26 | Bonn Nov |','|---|---:|---:|---:|---:|---:|']
for name,rows in [('Mittleres Tagesprofil beider Reihen entfernt',nl_level),('zusätzlich individuelle lineare Stundenrampe der Frequenz entfernt',nl_control)]:
    lines.append('| '+name+' | '+' | '.join(fmt(r['r_clean']) for r in rows)+' |')
lines.append('| Tagesprofil und individuelle Tagesmittel beider Reihen entfernt | '+' | '.join(fmt(r['r_clock_and_day']) for r in nl_level)+' |')
lines.append('| Tagesprofil, individuelle Tagesmittel und lineare Stundenrampe entfernt | '+' | '.join(fmt(r['r_clock_and_day']) for r in nl_control)+' |')
lines+=['','Die Vorzeichen bleiben in beiden Hälften aller Monate erhalten. Nach zusätzlichem Tagesmittelabzug ebenfalls gleichgerichtet. '
    'Die unabhängige Rekonstruktion stimmt mit dem Screening überein; 2.000 Tages-Blockbootstrap-Wiederholungen sind in '
    '[kontrolle_nl.json](laenderfrequenz/kontrolle_nl.json) dokumentiert. '
    'Auch dieser Zusammenhang ist moderat; Bilanz-/Regelgrößen reagieren selbst auf den Netzzustand. Kein Nachweis einer einseitigen Ursache.','',
    '![Niederländischer Bilanzsaldo gegen Frequenz nach Stundenrampen- und Tagesprofilkontrolle](laenderfrequenz/nl_bilanzsaldo.png)','',
    '## 2. Europäische Residuallaständerung und Frequenzunruhe','',
    'Marktgröße: Betrag der Änderung der gemeldeten CE-Residuallast zwischen benachbarten Viertelstunden. '
    'Netzgröße: RMS der Frequenz-Minutenmittel nach Entfernung der individuell angepassten Geraden in JEDER Viertelstunde, '
    'anschließend ein festes gleitendes Stundenmittel (vier vollständige Viertelstunden). '
    'Mittleres Tagesprofil beider Reihen entfernt, beide Zeitachsen 06–20 Uhr, Zeitversatz null.','',
    '| Jul 25 | Okt 25 | Jul 26 | Okt 26 | Bonn Nov |','|---:|---:|---:|---:|---:|',
    '| '+' | '.join(fmt(r['r_clean']) for r in resid)+' |','',
    'Der Zusammenhang ist in beiden Oktobermonaten und der Bonner Woche deutlich; im Juli 2026 fehlt er. '
    'Oktober 2026: nach zusätzlichem Tagesmittelabzug '+fmt(resid[3]['r_within_day'])+
    ', Monatshälften '+ ' / '.join(fmt(v) for v in resid[3]['r_first_second_half'])+
    ', Tages-Blockbootstrap 95 % ['+'; '.join(fmt(v) for v in resid[3]['day_bootstrap_95pct'])+']. '
    'Das übersteht die lineare Viertelstundenrampenkontrolle; es ist aber kein ganzjährig replizierter Zusammenhang. '
    'Nichtlineare oder wechselnde Fahrplanwirkungen können verbleiben. '
    'Die europäischen Quellen sind Meldesummen mit festem, je Quelle teilweise unterschiedlichem Gebietsumfang.','',
    '![Residuallast und Frequenzunruhe vor/nach linearer Rampenkontrolle](frequenz/residuallast_kontrolle.png)','',
    '## 3. Harmonische gegen Marktdaten','',
    '**Die Hn-Reihen sind signierte Leistungsharmonische L1N in Prozent**, keine nachgewiesenen Spannungs-/Stromharmonischen. '
    'THD heißt im Export THD W L1N und behält die ungeklärte Einheit Exportwert. '
    'H1 ist je Messort konstant (Mainz −100, Bonn +100) und ausgeschlossen. '
    'Viele Kanäle sind konstant null; H3 variiert nur in Mainz, H11/H13/H17/H19 nur in Bonn. '
    'Eine standortübergreifende Vermischung würde Scheinkorrelationen erzeugen.','',
    'Die Werte unten entfernen sowohl das mittlere lokale Tagesprofil als auch individuelle Tagesmittel von BEIDEN Reihen.','',
    '| Paar und feste Operatoren | Mainz | Bonn | Einordnung |','|---|---:|---:|---|',
    '| BE-Ausgleichsenergiepreis: Minimum 1 h ↔ H11: Mittel 1 h | nicht auswertbar | '+fmt(be['r_within_day'])+' | H11 in Mainz konstant; starker lokaler Kandidat |',
    '| DE-Last: Wert ↔ H7: Betrag | '+' | '.join(fmt(r['r_within_day']) for r in load_h7['periods'])+' | deutlich stärker in Bonn |',
    '| DE-PV: Maximum 1 h ↔ H3: Wert | '+fmt(pv_h3['r_within_day'])+' | nicht auswertbar | H3 in Bonn konstant; nur 06–20 Uhr |','',
    'BE-Preis/H11: roh '+fmt(be['r_raw'])+', nach Zeitkontrollen '+fmt(be['r_within_day'])+
    '; 95%-Tages-Blockbootstrap ['+'; '.join(fmt(v) for v in be['day_bootstrap_95pct'])+']. '
    'Beide Halbkampagnen bleiben positiv; beim Auslassen jeweils eines Tages bleibt der Befund erhalten. '
    'Ohne Minimumoperator, bei direkten Werten, verbleibt r = '+fmt(be_variants['Wert'])+'; bei Stundenmitteln beider Reihen '+fmt(be_variants['Mittel 1h'])+'. '
    'Die Differenzen beider Größen korrelieren dagegen kaum: r = '+fmt(be_variants['Differenz'])+'. '
    'Nach zusätzlicher linearer Berücksichtigung der aktuellen deutschen Last, ihres festen Stundenmittels und des örtlichen Spannungs-Stundenmittels '
    'bleibt bei identischen '+str(partial['n'])+' Beobachtungen ein partielles r = '+fmt(partial['rows'][-1]['r_partial'])+' übrig. '
    'Diese Größen erklären einen Teil der Korrelation; örtliche Geräte und weitere gemeinsame Einflüsse bleiben offen. '
    'Die Preisrichtungen A04/A05 sind in diesen BE-Daten identisch und keine zwei unabhängigen Bestätigungen. '
    'Sieben Tage Bonn und ein dort erst variierender Kanal erlauben keine allgemeine Netzaussage.','',
    'DE-Last/H7: Bonn roh 0,81309, nach den beiden Zeitkontrollen '+fmt(load_h7['periods'][1]['r_within_day'])+
    '; Mainz nach denselben Kontrollen nur '+fmt(load_h7['periods'][0]['r_within_day'])+'. '
    'NL-Gas gegen geglättete L2-Norm der Leistungsharmonischen bleibt lediglich moderat (−0,22932 / −0,27066); '
    'das Bonner Bootstrapintervall umfasst null. Diese L2-Norm ist ein Analyseproxy, keine normgerechte THD. '
    'Kein Harmonik–Markt-Paar erreicht bereinigt in beiden Messkampagnen |r| ≥ 0,3.','',
    '![Belgischer Ausgleichsenergiepreis gegen H11, Bonn](harmonische/be_preis_h11.png)','',
    '## 4. Netzdaten untereinander','',
    '| Paar | Mainz | Bonn |','|---|---:|---:|']
for name,r in [('THD W ↔ |H5|',thd5),('THD W ↔ |H7|',thd7)]:
    lines.append('| '+name+' | '+' | '.join(fmt(z['r_clean']) for z in r['rows'])+' |')
lines+=['','Auch hier sind Tagesprofile und individuelle Tagesmittel entfernt. THD und einzelne Harmonische sind eng verwandte Verzerrungsgrößen '
    '(mögliche Teil-Ganzes-Beziehungen), keine unabhängige Entdeckung. '
    'Nur Bonn: THD/H11 als Stundenmittel erreicht 0,85227; H17/H19 als Stundenmittel 0,48889. '
    'Frequenz gegen Harmonische liefert keinen starken über beide Messorte replizierten Kandidaten.','',
    '## Was diese Suche nicht belegt','',
    'Hohe Einzelkorrelationen sind keine Kausalbelege. Der hohe Bonner Wind/PV-Frequenztreffer von 0,62093 fällt nach Tagesmittelabzug auf 0,12949. '
    'Die Marktgrößen sind grenzüberschreitend gekoppelt; ein Treffer mit BE oder NL identifiziert keinen lokalen Verursacher. '
    'Bootstrapintervalle resampeln ganze Tage und berücksichtigen die Abhängigkeit innerhalb des Tages, '
    'aber keine Auswahlverzerrung durch die breite Suche und keine längerfristige Autokorrelation. '
    'Geglättete Daten und stündliche Originalmeldungen erzeugen keine zusätzlichen unabhängigen Beobachtungen. '
    'Frequenz-Minutenmittel enthalten keine Schwankungen unterhalb einer Minute.','',
    'Die Oktober-2026-Gerätezeit wurde mit festem UTC+02 importiert; der tatsächliche Zeitbezug nach der Zeitumstellung ist ungeklärt. '
    'Ausgewählte Kandidaten sind deshalb zusätzlich bis einschließlich 24. Oktober geprüft.','',
    '## Reproduktion und Dateien','',
    '- [Frequenz: Hauptbefunde](frequenz/HAUPTBEFUNDE.md), [Suche](frequenz/suche.py), [Kontrollen](frequenz/kontrollen.py).',
    '- [Einzelne CE-Meldegebiete](laenderfrequenz/BERICHT.md), [NL-Kontrolle](laenderfrequenz/kontrolle_nl.py).',
    '- [Harmonische: Suche](harmonische/BERICHT.md), [Detailkontrollen](harmonische/KONTROLLEN.md), [Suche](harmonische/suche.py), [Detailrechnung](harmonische/details.py).',
    '- [Netz–Netz](netz/BERICHT.md), [unabhängige OLS-Prüfung](netz/pruefen.py).','',
    'Python: vorhandene `.venv\\Scripts\\python.exe`, NumPy und Matplotlib; keine Zusatzinstallation erfolgt. '
    'Für Laptopläufe empfiehlt sich `OPENBLAS_NUM_THREADS=1`. '
    'Alle vollständigen Ergebnistabellen/Ranglisten, Suchdefinitionen und Quellenhashes liegen in den Unterordnern. '
    'Der Harmonikzweig enthält einen normierten komprimierten Marktsnapshot und kann ohne Rohcache wiederholt werden. '
    'Das vollständige zusätzliche Länderscreening benötigt den bestehenden Offlinecache; die Eingänge der angezeigten Kandidaten werden mitgeliefert.']
extra=HERE/'fruehere_formeln/BERICHT.md'
if extra.exists():
    audit=read('fruehere_formeln/kontrollen.json')
    lines+=['','## Zusatz: früher gefundene stark geglättete Formeln','',
        'Bereits früher gewählte 12-/24-Stunden-Formeln wurden von einem weiteren Subagent gesondert nachgeprüft, '
        'ohne eine neue Fensteroptimierung. Diese Nachrechnung ist nicht in den obigen Screeningzahlen enthalten. '
        'Bei PV und Residuallast werden unten beide Seiten auf 06–20 Uhr begrenzt.','',
        '| Festes altes Rezept | Kampagne | roh | Tagesprofil und Tagesmittel entfernt | letztes Drittel nach 24 h Abstand, bereinigt | n im letzten Teil |',
        '|---|---|---:|---:|---:|---:|']
    selected_recipes=[('bonn_h7_last','bonn','all_hours','H7 und DE-Last: beide Mittel 12 h → Differenz'),
        ('bonn_h5_residuallast','bonn','local_06_20','H5 und DE-Residuallast: beide Mittel 24 h'),
        ('mainz_h3_pv','mainz','local_06_20','H3 Minimum 12 h ↔ DE-PV Maximum 1 h')]
    for key,campaign,gate,label in selected_recipes:
        row=next(r for r in audit['results'] if r['recipe']['key']==key and r['campaign']==campaign)
        values=row['variants'][gate];allv=values['all'];test=values['test_guard24h']
        f=lambda v:'nicht auswertbar' if v is None else fmt(v)
        lines.append('| '+' | '.join([label,campaign.title(),f(allv['raw_r']),f(allv['both_r']),f(test.get('both_r')),str(test['n'])])+' |')
    lines+=['','Die alte Bonner H7/Last-Korrelation von etwa 0,92 bleibt über die ganze Woche nach Zeitkontrollen noch hoch, '
        'trägt aber im kurzen, zeitlich abgetrennten und bereinigten Reststück nicht. In Mainz hat dasselbe Rezept nach Bereinigung sogar ein anderes Vorzeichen. '
        'Nur sieben Tage Bonn und 12-/24-Stunden-Überlappungen erlauben keine verlässliche Zahl unabhängiger Beobachtungen. '
        'Die alten rückblickend ausgewählten Teilstücke sind keine unabhängige prospektive Validierung. '
        'Insbesondere betrifft das sehr hohe r ≈ −0,99370 im Bonner Tageszeit-Test der 24-h-Residuallastformel nur 16 überlappende Uhrzeitpositionen zweier Teil-Tage '
        '(15 Residualfreiheitsgrade nach Zeitkontrolle), nicht 72 unabhängige Messungen. '
        'Die alten inklusiven Fenster umfassen 49 bzw. 97 Viertelstundenwerte; die neuen festen Stundenfenster oben umfassen vier vollständige Viertelstunden. '
        '[Vollständiger gezielter Audit](fruehere_formeln/BERICHT.md).']
(HERE/'UEBERBLICK.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
print('Summary written:',sum(counts.values()),'screening calculations')
