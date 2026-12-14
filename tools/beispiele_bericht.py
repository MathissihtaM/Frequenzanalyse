"""Human-readable methods and screening findings; no statistical re-estimation."""
from projektpfade import ROOT
import html,json

REPORT=ROOT/'daten/berichte/beispiele';WEB=ROOT/'editor/web'
def load(p):return json.loads(p.read_text(encoding='utf-8'))
def fmt(value):return '–' if value is None else f'{value:+.3f}'.replace('.',',')
def main():
 overview=load(REPORT/'screening-ueberblick.json');report=load(REPORT/'auswertung.json')
 text=['# Geprüfte Beispiele und breite Suche','',
 'Die GUI enthält 15 neue Beispiel-Auswertungen. Sie liegen unter **Geprüfte Beispiele/**, getrennt von persönlichen Auswertungen. Bestehende persönliche Auswertungen werden nicht verändert. Die bisher nicht nutzbaren Prognose-/Preisvorlagen mit fehlenden Quellen wurden entfernt.','',
 '## Bedienung','',
 'Ein Beispiel starten und die Messzeiträume einzeln vergleichen. X und Y starten mit entferntem Tagesprofil; beim Bonner Preis/H11-Beispiel mit zusätzlichen Last-/Spannungskontrollen. Die X-/Y-Auswahl bietet auch Rohwerte und die zusätzliche Tagesmittelkontrolle. Diese Varianten sind berechnete Quellen, keine versteckten gleitenden Operatoren. Die ursprünglichen Mess- und Marktreihen bleiben unverändert.','',
 '## Verfahren','',
 '- Feste, nicht überlappende UTC-Stunden. Native Intervallmittel werden nach tatsächlicher Dauer gewichtet; mindestens 57 von 60 Minuten müssen abgedeckt sein. Frequenz aus Minutenmitteln, kein bloßes Abgreifen des Minutenwertes am Stundenanfang.',
 '- Änderungen vergleichen ausschließlich benachbarte vollständig verfügbare Stunden. Fehlende Bestandteile einer Summe/Differenz werden nicht als null behandelt.',
 '- Alle Varianten eines Beispiels verwenden je Messzeitraum exakt dieselben gültigen X-/Y-Paare. Tagesprofilabzug je lokaler Stunde und Messzeitraum; zusätzlich iterative Entfernung individueller Tagesmittel bei Lücken.',
 '- Frequenzunruhe ist RMS nach Entfernung der individuell linearen Stundengeraden. Keine Frequenzsteigung als Beispielgröße und keine Aussage über Schwankungen unterhalb einer Minute.',
 '- PV-haltige Vergleiche auf beiden Seiten 06–20 Uhr Europe/Berlin. Mainz nur bis 24. Oktober 2026 einschließlich, vor ungeklärter Loggerzeit nach der Zeitumstellung. Bonn ist eine zusätzliche einwöchige Kampagne, kein voller Vergleichsmonat.',
 '- 1.000 lokale Tages-Blockbootstrap-Wiederholungen, Tagesprofile jeweils neu geschätzt. Keine Korrektur für nachträgliche Auswahl aus vielen verwandten Varianten; keine unabhängigen p-Werte, keine Kausal- oder Prognosevalidierung.',
 '- Die Bootstrapintervalle beziehen sich auf die Tagesprofilstufe, nicht auf die zusätzliche partielle Last-/Spannungs-/Preiskontrolle. Allgemeine Halbzeitfelder entfernen das Tagesprofil je Hälfte neu; die besonderen Kontroll-Halbzeitfelder rechnen zusätzlich Tagesmittel und Kovariaten je Hälfte neu heraus.',
 '- Diese festen Stundenvergleiche sind ein neuer, konservativer Auflösungscheck. Zahlen müssen nicht mit früheren Viertelstunden-/gleitenden Analysen übereinstimmen. Unterschiedliche Quellenformen sind keine statistisch unabhängigen Belege.','',
 '## Umfang der breiten Suche','',
 f"{overview['inputSources']} numerische Quellen mit geeigneter Auflösung; {overview['distinctSourceShapes']} unterschiedliche variable Quellenformen nach Entfernen affiner Duplikate. {overview['testedRecipes']} auswertbare Quell-/Operator-/Zielkombinationen und {overview['testedPeriodComparisons']} Zeitraumvergleiche. Zwei feste Marktoperatoren (Wert, Stundenänderung), zwei feste Frequenzgrößen (Niveau, Unruhe) sowie H7-Betrag und H11 als lokale Harmonik-Ziele. Kein Zeitversatz und keine Fensteroptimierung.",'',
 '## Zusätzliche auffällige Beispiele','',
 '- **Ungewollter Austausch:** Der qualitätsgesicherte deutsche Negativrichtungswert bleibt nach Tagesprofil- und Tagesmittelkontrollen in allen vier längeren Zeiträumen negativ mit dem Frequenzniveau verbunden. Auch die beiden Zeitraumhälften sind gleichgerichtet. Nachträglich ausgewählter Kandidat; Definition und Rückkopplung verbieten eine einseitige Ursachenbehauptung.',
 '- **CE-Ausgleichsenergiepreisindex:** Stundenänderungen bei Überschuss liefern eine moderate, über mehrere Zeiträume gleichgerichtete Beziehung. Das ist ein ex-post-Regel-/Bilanzzusammenhang, keine nachgewiesene Prognosefähigkeit.',
 '- **k·Δf:** Ein besonders hoher Treffer, aber bewusst als Plausibilitätskontrolle geführt. Die Frequenzabweichung steckt bereits in der veröffentlichten Größe; keine unabhängige Entdeckung.',
 '- **aFRR Soll/Ist:** Der neue direkte Vergleich zeigt, wie stark die beiden Veröffentlichungen gemeinsam schwanken und was nach Zeitkontrollen übrig bleibt. Unterschiede allein sind kein Nachweis einer Regelfehlfunktion.','',
 '- **Deutscher aFRR-Mindestarbeitspreis/H11:** In der Bonner Woche stärkerer lokaler Preiskandidat, der auch nach zusätzlicher Berücksichtigung von deutscher Last, örtlicher Spannung und belgischem Preis positiv bleibt. Keine Wiederholung an einem zweiten Messort möglich, da H11 in Mainz konstant ist. Halbzeit- und Leave-one-day-out-Kontrollen stehen im Ergebnisbericht; deren kurze Teilstichproben sind keine unabhängige Validierung. Mehrere deutsche Gebots-/Ergebnisreihen sind auf dieser Woche identisch und keine mehrfachen Bestätigungen.','',
 'Bei Soll/Ist liegt die Stundenmittelkorrelation hier ungefähr bei 0,998–0,999. Das kann kurze Trackingfehler innerhalb einer Stunde verdecken und belegt weder Sekundengenauigkeit noch die Fehlerfreiheit einer Regelung. Laut [Netztransparenz](https://www.netztransparenz.de/de-de/Regelenergie/Daten-Regelreserve/Aktivierte-Regelleistung) bezeichnet betriebliche aktivierte aFRR die physikalisch gelieferte Leistung aus den Anbieterdaten; qualitätsgesicherte Daten haben einen Abrechnungsbezug.','',
 'Die Definition von Difference als verbleibender ungewollter Austausch nach Regelenergie und Zusatzmaßnahmen ist im [Netztransparenz-Erläuterungsdokument, Abschnitt 4.3](https://www.netztransparenz.de/xspproxy/api/staticfiles/ntp-relaunch/dokumente/regelenergie/regelenergie%20%28%C3%BCs%29/rl-erlaeuterungen_ntp_20230710.pdf) beschrieben.','',
 '## Monatswerte der Beispiele','',
 '| Beispiel | Jul 2025 | Okt 2025 | Jul 2026 | Mainz vor Umstellung | Bonn |',
 '|---|---:|---:|---:|---:|---:|']
 sections=[]
 for key,entry in report['recipes'].items():
  rows={r['period']:r for r in entry['statistics']};ids=['vergleich-2025-07','vergleich-2025-10','vergleich-2026-07','mainz','bonn']
  text.append('| '+entry['recipe']['title']+' | '+' | '.join(fmt(rows.get(i,{}).get('r_profile')) for i in ids)+' |')
  body='<h2>'+html.escape(entry['recipe']['title'])+'</h2><p>'+html.escape(entry['recipe']['note'])+'</p><table><thead><tr><th>Zeitraum</th><th>Stunden</th><th>Roh-r</th><th>Tagesprofil entfernt</th><th>zusätzlich Tagesmittel</th><th>Zusatzkontrollen</th></tr></thead><tbody>'
  for r in entry['statistics']:body+='<tr>'+''.join('<td>'+html.escape(str(v))+'</td>' for v in [r['label'],r['n'],fmt(r['r_raw']),fmt(r['r_profile']),fmt(r['r_within_day']),fmt(r.get('r_extra_controls'))])+'</tr>'
  body+='</tbody></table>'
  for row in entry['statistics']:
   if 'r_control_halves' in row:body+='<p>Zusatzkontrolle, beide Zeitraumhälften: '+', '.join(fmt(v) for v in row['r_control_halves'])+'. Jeweils einen Tag ausgelassen: '+', '.join(fmt(v) for v in row['r_control_leave_day_out'])+'.</p>'
  sections.append(body)
 text+=['','Die Tabelle zeigt **r nach Tagesprofilabzug**, nicht gepoolte Werte. Rohwerte, Tagesmittelkontrolle, Halbzeitprüfungen, Tagesbootstrap und zusätzliche Bonner Kontrollen stehen vollständig in `daten/berichte/beispiele/auswertung.json` und im Methodenblatt der GUI.','',
 '## Reproduktion','',
 '```powershell',
 '.venv/Scripts/python.exe tools/beispiele_aufbereiten.py',
 '.venv/Scripts/python.exe tools/beispiele_bericht.py',
 '.venv/Scripts/python.exe tools/beispiele_pruefen.py',
 '```','',
 'Der Standardlauf arbeitet vollständig offline mit den versionierten GUI-Daten und `daten/konfiguration/beispiel-eingaben.json.gz`. Dieses Zusatzpaket enthält den echten deutschen A86-Anteil, den niederländischen Bilanzsaldo und den belgischen Preis aus den dokumentierten normierten Eingängen. `--prepare-inputs` benötigt deren ursprüngliche Analysedateien, ist für die Reproduktion aus dem Repository aber nicht erforderlich. `--publish-only` verwendet die bereits berechnete breite Suche; `--screen-only` veröffentlicht keine GUI-Beispiele. Der Stunden-Cache wird anhand aller Eingangsprüfsummen validiert. Anschließend GUI neu bauen.','']
 (ROOT/'docs/BEISPIELE.md').write_text('\n'.join(text),encoding='utf-8')
 page='<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Beispiel-Auswertungen · Methoden</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:1100px;margin:40px auto;padding:0 20px;color:#242424}table{border-collapse:collapse;display:block;overflow:auto}td,th{padding:7px 12px;border-bottom:1px solid #ddd;text-align:right}td:first-child,th:first-child{text-align:left}h2{margin-top:2em}a{color:#216956}</style><h1>Beispiel-Auswertungen: Methoden und Ergebnisse</h1><p>Rohwerte und Kontrollen auf exakt denselben gültigen Stunden. Messzeiträume einzeln vergleichen. Die Beispiele sind explorativ, kein Kausalnachweis.</p><p>Feste UTC-Stunden, mindestens 57 von 60 Minuten abgedeckt. Keine Lückeninterpolation. Tagesprofil je lokaler Stunde und Messzeitraum entfernt; optional zusätzlich individuelle Tagesmittel. Mainz nur vor der Zeitumstellung, Bonn nur eine Woche. Blockbootstrap über ganze Tage, ohne Mehrfachsuchkorrektur. Die Stundenwerte sind kein Ersatz für frühere Viertelstundenanalysen.</p><p>In der X-/Y-Auswahl zwischen Rohwerten und Kontrollstufen wechseln. Persönliche Auswertungen werden nicht überschrieben. <a href="/beispiele-auswertung.json">Vollständige Kennzahlen und Konfiguration</a></p>' + ''.join(sections)+'</html>'
 (WEB/'public/beispiele-methodik.html').write_text(page,encoding='utf-8')
 (WEB/'public/beispiele-auswertung.json').write_text(json.dumps(report,ensure_ascii=False,allow_nan=False,indent=2)+'\n',encoding='utf-8')
 print('Example guide and GUI methods page generated.')
if __name__=='__main__':main()
