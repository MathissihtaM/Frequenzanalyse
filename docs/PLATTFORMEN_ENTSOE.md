# IGCC, PICASSO und MARI aus ENTSO-E

Die Erweiterung ergänzt die Daten von regelleistung.net und Netztransparenz für die unveränderten Messzeiträume aus `editor/web/lib/measurement-runs.ts`: Juli/Oktober 2025, Juli 2026, das September-Driftfenster und die Messungen im Oktober/November 2026. Zeitstempel stehen in UTC; Grenzen sind inklusiver Anfang und exklusives Ende.

## Räumlicher Umfang und Datenfamilien

Abgerufen werden die vier deutschen ÜNB-Gebiete: 50Hertz, Amprion/Luxemburg, TenneT und TransnetBW. Amprion/Luxemburg ist das gemeinsam veröffentlichte Gebiet `10Y1001C--00002H`; es wird ausdrücklich so bezeichnet. Es ist keine zusätzliche reine deutsche Länderreihe. Die bisher vorhandenen kontinentaleuropäischen Meldesummen bleiben davon getrennt.

| Datenfamilie | ENTSO-E-Dokument / Prozess | Übernahme |
|---|---|---|
| IGCC-Netting | B17 / A63 | Import/Export, Veröffentlichungsstatus, ursprüngliche MWh je Intervall und zusätzlich mittlere MW bei eindeutiger Intervalllänge |
| PICASSO-Austausch | B17 / A51 | Import/Export; 4-Sekunden-Energien in mittlere MW umgerechnet und zu Minutenwerten verdichtet |
| PICASSO-Grenzpreise | A84 / A67, A96, Standardprodukt A01 | Zentrale aFRR-Auswahl, getrennte Richtungen und Preiskategorien; Minutenmittel |
| Lokale aFRR-Preise | A84 / A68, A96 | Zusätzlich abgefragt und klar von zentralen PICASSO-Grenzpreisen unterschieden |
| MARI-Mengen | B17 / A60 und A61 | Geplante und direkte Aktivierung getrennt; native MWh und zusätzlich mittlere MW |
| MARI-Grenzpreise | A84 / A60 und A61, A97, Standardprodukt A01 | Geplante/direkte Aktivierungen und Richtungen getrennt; native Intervalle |
| Elastische Nachfragen | A37 / A47 und A51, B75 | Beide Prozesse abgefragt; dokumentierte REST-Ablehnungen bleiben gesondert sichtbar |
| Fallbacks | A53 / A63, A51, A47; C47, A53, A54, A83 | Trennungen der ÜNB-Gebiete sowie Wartungen, Ausfälle und Algorithmusmeldungen der gesamten Plattform; Ereignisregister und positive Ereigniszeitanteile |

Für Wartungen, Plattformausfälle und Algorithmusmeldungen werden die virtuellen Plattformgebiete verwendet: IGCC `10Y1001C--00119X`, PICASSO `10Y1001C--00090V`, MARI `10Y1001C--00085O`. Trennungen einzelner ÜNB werden dagegen mit deren Gebietskennung abgefragt. Ein plattformweites Ereignis ist keine Aussage darüber, welche konkrete Anlage oder nationale Regelung ausgefallen ist.

Import/Export beziehen sich jeweils auf das genannte Gebiet. Es wird keine europäische Gesamtsumme gebildet und kein Gegenaustausch aus fehlenden Meldungen erfunden. Grenzpaarweise Austauschmengen und Kapazitätsgrenzen sind durch diese gebietsbezogenen Reihen nicht vollständig abgedeckt.

## Aggregation und Datenqualität

- **A01** bezeichnet einzelne feste Zeitintervalle. Nicht veröffentlichte Positionen bleiben fehlend.
- **A03** bezeichnet gültige variable Datenblöcke. Der veröffentlichte Wert gilt bis zum nächsten Punkt bzw. bis zum Periodenende. Ein ausdrücklich leerer Punkt unterbricht die Gültigkeit. Ein Block wird niemals über seine erklärte Gültigkeit hinaus verlängert.
- Hochaufgelöste Werte werden auf feste **60-Sekunden-Intervalle** verdichtet. Der Mittelwert wird nach der tatsächlichen Gültigkeitsdauer gewichtet. Mindestens 57 von 60 Sekunden müssen verfügbar sein. Die tatsächlich abgedeckten Sekunden bleiben je Minute gespeichert. Bei einem regulären 4-Sekunden-Raster reicht eine einzige fehlende Probe bereits aus, um unter 57 Sekunden zu fallen.
- 4-Sekunden-Energien in MWh werden vor der Mittelung mit `3600 / nativeResolutionSeconds` in MW umgerechnet. MWh und MW werden niemals gleichgesetzt. Native Viertelstundenenergien bleiben als MWh erhalten; die zusätzliche MW-Reihe verwendet denselben expliziten Umrechnungsfaktor.
- Preise werden nach Zeit gewichtet, nicht nach gehandelter Energie. Fehlende Preise in einer Richtung werden nicht zu null. Ein Minutenpreis kann fehlen, wenn der veröffentlichte Preis nicht für einen ausreichenden Teil dieser Minute definiert ist.
- Positive/negative Regelrichtung, Import/Export, Preiskategorie sowie vorläufiger/endgültiger Stand bleiben getrennt. Stornierte und zurückgezogene Ereignisse erzeugen keine aktive Ereignisreihe. Bei gleichem Ereignisdokument wird die neueste Revision berücksichtigt.
- Für Fallbacks enthält die GUI den Anteil der Minute mit mindestens einem gemeldeten Ereignis. Überlappende Meldungen werden als Zeitvereinigung behandelt. Außerhalb gemeldeter Ereignisse bleibt die Reihe fehlend; aus der bloßen Abwesenheit einer Meldung wird kein bestätigter Normalbetrieb abgeleitet.
- `No matching data` ist eine bestätigte Leermeldung. Eine abgewiesene Parameterkombination ist eine **Abfrageablehnung**, keine bestätigte leere Datenreihe. Backend- und Netzwerkfehler sind Abruffehler und müssen nachgeholt oder ausdrücklich als offen ausgewiesen werden.

Der REST-Endpunkt hat die hier verwendete A37/A51-Abfrage für elastische aFRR-Nachfragen mit „The provided parameters do not match the dataItem parameters or values“ abgewiesen. Aus dieser Antwort werden keine Zahlenwerte erzeugt. Die konkrete Abfrage und Originalantwort bleiben nachvollziehbar. Daraus folgt keine Aussage, dass es tatsächlich keine elastische aFRR-Nachfrage gab.

## Nachweise und Reproduktion

Der vollständige Abruf vom 9. Dezember 2026 umfasst **1.756 beantwortete Abfragen**, **84 GUI-Zeitreihen** und **2.508.492 Werte**: 17 IGCC-, 16 PICASSO- und 51 MARI-Reihen einschließlich getrennter Einheiten, Richtungen und Veröffentlichungsstände. Der Ereignisbericht bewahrt 33 Originalmeldungen; nach Revisions- und Statusauswahl bleiben 30 Ereignisintervalle. 48 Abfragen der elastischen aFRR-Nachfrage wurden ausdrücklich abgewiesen. Es bestehen keine offenen technischen Abruffehler. Die Zahlen bezeichnen die vorhandenen Veröffentlichungen innerhalb unserer Messfenster, keine lückenlose Abdeckung jedes Messfensters durch jede Datenfamilie.

`daten/berichte/plattformen-entsoe-report.json` enthält die Gebietskennungen, Messzeitfenster, sämtliche angefragten Parameter ohne Zugangsschlüssel, Originalprüfsummen, Teilabrufe, Leermeldungen, Ablehnungen, Abruffehler, Zeitreihenabdeckung und Ereignisdatensätze. `requestProcessingComplete` zeigt, ob alle angefragten Abschnitte beantwortet wurden; `allQueriesAccepted` bleibt bei einer expliziten Abfrageablehnung falsch.

Originale XML-/ZIP-Antworten und kompakte Zwischenergebnisse liegen im ignorierten `.comparison-cache/entsoe-platforms/`. Bei Server-Timeouts wird ein großer hochaufgelöster Abschnitt in kleinere Teilabrufe zerlegt. Ein zusammengesetzter Quellenhash wird im Bericht ausdrücklich als Hash der untergeordneten Quellenhashes bezeichnet; die ursprünglichen Antworten bleiben einzeln erhalten.

1. `.venv/Scripts/python.exe tools/plattformen_entsoe.py --download --workers 8` lädt und veröffentlicht sämtliche konfigurierten Datenfamilien. Zugang wie bei den vorhandenen ENTSO-E-Importen über `ENTSOE_API_TOKEN` oder den bereits verwendeten GCP-Secret-Zugang; keine Speicherung oder Ausgabe von Zugangsschlüsseln.
2. Ohne `--download` wird ausschließlich der lokale Cache aufbereitet. `--core-only` und `--aux-only --download-only` ermöglichen getrennte Abrufläufe; anschließend muss ein vollständiger Lauf alle Familien zusammenführen.
3. `.venv/Scripts/python.exe -m unittest discover -s tools -p "test_*.py"` prüft Zeitblöcke, explizite Lücken, Einheiten, Quellenabgleich und Ereignisrevisionen.
4. `.venv/Scripts/python.exe tools/plattformen_entsoe_pruefen.py` gleicht das gesamte Abfrageinventar, die GUI-Reihen und sämtliche verwendeten Originalprüfsummen ab.
5. `node editor/web/check-local-data.mjs` prüft den vollständigen GUI-Katalog. Anschließend in `editor/web` mit `npm run build:local` den statischen GUI-Build aktualisieren.

Die Quellen stehen unter **Regelenergie · ENTSO-E · IGCC/PICASSO/MARI**. Vorlagen für den Vergleich mit der Netzfrequenz werden angeboten, sobald die entsprechende Quelle verfügbar ist. Die ursprünglichen Frequenzmessungen werden nicht ersetzt.

## Offizielle Spezifikationen

- [ENTSO-E: Übersicht der Veröffentlichungen und Schnittstellen](https://transparencyplatform.zendesk.com/hc/en-us/articles/17260622859412-Transparency-Platform-Help-page)
- [Netted and Exchanged Volumes](https://transparencyplatform.zendesk.com/hc/en-us/articles/12826567169684-Netted-and-Exchanged-Volumes-IN-IFs-3-10-aFRR-IFs-3-16-mFRR-IFs-3-17)
- [ENTSO-E-XML-Beispiel für aktivierte Preise und aFRR-CBMPs](https://gitlab.entsoe.eu/transparency/xml-examples/-/blob/main/Balancing/Prices%20of%20Activated%20Balancing%20Energy%20%5BTR%2017.1.F%2C%20IF%20aFRR%203.16%5D%20-%20XSD4%3A1.xml)
- [Fall-backs](https://transparencyplatform.zendesk.com/hc/en-us/articles/16653676447380-Fall-backs-7-2-3-11-3-10)
- [REST-API](https://documenter.getpostman.com/view/7009892/2s93JtP3F6)
