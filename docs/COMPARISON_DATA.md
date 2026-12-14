# Vergleichsmonate Juli/Oktober 2025 und Juli 2026

## Zusätzliche Regelenergie- und Ausschreibungsdaten

Die Erweiterung aus regelleistung.net und Netztransparenz ist in [REGELLEISTUNG.md](REGELLEISTUNG.md) dokumentiert. Sie ergänzt Betriebs-/Abrechnungsdaten, FCR-/aFRR-/mFRR-Ausschreibungen, anonymisierte Gebotskennzahlen und öffentliche Tagesübersichten für die bestehenden Messzeiträume. Sekündlicher SRL-Sollwert und ÜNB-Frequenz werden als 60-Sekunden-Mittel mit mindestens 57 gültigen Sekunden übernommen. Quellen und neue Vorlagen stehen in Analytics unter „Regelenergie“.

Die gebietsbezogenen IGCC-, PICASSO- und MARI-Veröffentlichungen aus ENTSO-E werden mit denselben Messzeitfenstern ergänzt. Mengen, Grenzpreise, Ereignisse und die Regeln für Minutenmittel und Originaleinheiten sind in [PLATTFORMEN_ENTSOE.md](PLATTFORMEN_ENTSOE.md) beschrieben.

## Zusätzliches Driftfenster am 16. September 2026

Die Messreihenauswahl enthält außerdem **„Freiburg · Frequenzdrift 16. Sep. (±5 h)“**: 15.09.2026 19:00 bis 16.09.2026 12:00 MESZ (UTC: 15.09. 17:00 bis 16.09. 10:00, Ende exklusiv). Grundlage ist der beobachtete Drift von 00 bis 07 Uhr mit jeweils fünf Stunden Vor- und Nachlauf. Die Vorlage „Frequenzdrift · 16. September 2026 (±5 h)“ öffnet dieses Fenster mit Frequenz und gleitendem 30-Minuten-Mittel.

`daten/konfiguration/driftzeitraum.json` beschreibt die Grenzen maschinenlesbar. `tools/drift_europa.py` ergänzt alle 34 vorhandenen europäischen Metriken für dieses Fenster, ohne Türkei, Ukraine oder Nordafrika. Es gelten dieselben festen Meldegebiete und Erzeugungsarten wie in den Referenzmonaten. Je Reihe sind 62, 66 oder 68 der 68 Viertelstunden verfügbar; fehlende Werte bleiben fehlend. Abdeckung und Abrufhinweise stehen in `daten/berichte/drift-europa-report.json`. Reproduktion: `python tools/drift_europa.py --download --workers 4`; anschließend den lokalen GUI-Build aktualisieren.

`python tools/driftzeitraum_aufbereiten.py` importiert ausschließlich vorhandene Sekundenwerte aus `../Untersuchung_16_09_Frequenabweichung/data/frequency/grid_frequency_1s.json`, Quelle Energy-Charts / Fraunhofer ISE, Freiburg, CC BY 4.0. Es entstehen dieselben 1-Minuten-Mittelwerte, Viertelstundenmittel, Viertelstunden-OLS-Steigungen und maximalen Frequenzabweichungen wie bei den Vergleichsmonaten. Die 95-%-Mindestabdeckung gilt getrennt pro Block. 61 Sekunden fehlen: Deshalb fehlen ein Minutenmittel und ein Viertelstundenblock; es erfolgt keine Interpolation. Der Bericht steht in `daten/berichte/driftzeitraum-import-report.json`. `tools/frequenz_aufbereiten.py` bindet diesen Import nach der übrigen Aufbereitung erneut ein. Für Freiburg werden keine Spannung, THD oder Harmonischen erzeugt.

## Vergleichsmonate

Die Auswahlfelder „Freiburg … (Vergleich)“ beziehen sich auf vollständige Kalendermonate in Europe/Berlin. Intern stehen alle Zeitstempel in UTC. Der Oktober 2025 umfasst wegen der Zeitumstellung 2.980 Viertelstunden, die beiden Juli-Monate jeweils 2.976.

## Netzfrequenz

Quelle: **Energy-Charts.info / Fraunhofer ISE, Messort Freiburg**, Synchrongebiet Kontinentaleuropa. Öffentliche API: <https://api.energy-charts.info/>; Beschreibung und Lizenz: <https://api.energy-charts.info/openapi.json>. Frequenzwerte sind laut API ab 1. Mai 2022 in Sekundenschritten verfügbar. Lizenz CC BY 4.0, Quellenangabe erforderlich.

`tools/vergleichsmonate.py` lädt die Daten in Abschnitten von höchstens drei Tagen und respektiert das öffentliche Rate-Limit beziehungsweise `Retry-After`. Antworten werden lokal unter `.comparison-cache/` komprimiert zwischengespeichert. Dieser Cache gehört nicht ins Repository.

Für jeden festen Uhrzeitblock xx:00–xx:15, xx:15–xx:30 usw. entstehen:

- `freq.json`: angezeigte arithmetische **1-Minuten-Mittelwerte** in `data`, ursprüngliche Viertelstundenmittel in `data15Minute` zur Reproduktion der bisherigen Auswertungen;
- `abweichung.json`: größte beobachtete absolute Abweichung von 50 Hz in mHz;
- `freq.json`, Feld `slope15PerMinute`: OLS-Ausgleichsgeradensteigung durch die Sekundenmesspunkte in Hz/min.

Ein Block benötigt mindestens 855 von 900 Sekundenwerten (95 %). Fehlende Blöcke werden nicht aufgefüllt. Der Importbericht enthält die Punktzahlen. Die Maxima aus Sekundenwerten können kurze Spitzen übersehen, die die eigenen höher aufgelösten Messungen erfassen. Auch die Messgeräte unterscheiden sich: Der Vergleich ist keine Gerätevalidierung und die Freiburger Messung keine lokale Frequenzmessung aus Mainz/Bonn.

Im aktuellen Import sind Juli 2025 mit 2.976 und Oktober 2025 mit 2.980 gültigen Viertelstunden vollständig. Juli 2026 enthält 2.878 von 2.976 gültigen Viertelstunden: Der 23. Juli (UTC) fehlt auch im separaten Tagesabruf, zwei weitere Blöcke unterschreiten die 95-%-Grenze. Die 98 ausgelassenen Zeitstempel stehen in `daten/berichte/comparison-import-report.json`.

Die vorhandenen eigenen Frequenzmesswerte und ihre vorberechneten Steigungen bleiben erhalten. Für Spannung, THD und Harmonische werden keine Vergleichswerte erzeugt.

## Markt- und Modelldaten

Die vorhandenen PowerMonitor-Monatsarchive werden für Last, Solar/Wind, thermische Erzeugung, Pumpspeicher, Day-Ahead-Preise, reBAP, NRV und die bereits ausgewählten Kraftwerksblöcke ergänzt. Native Zeitauflösungen bleiben erhalten: insbesondere Stundenpreise im Juli 2025 und überwiegend stündliche Einzelkraftwerksmeldungen. Fehlende Meldungen werden nicht als null behandelt.

Die regionale Wettermodellierung verwendet Open-Meteo und das vorhandene MaStR-Inventar vom November 2026, gefiltert nach Inbetriebnahmedatum. Historisch bereits stillgelegte Anlagen, die im späteren Inventar nicht mehr als in Betrieb gelten, fehlen möglicherweise. Es handelt sich deshalb um eine rückblickende Näherung. Die Biogasaufteilung verwendet weiterhin den bereits verwendeten festen Jahresanteil 2025. Batteriestichproben stammen aus den jeweiligen historischen Energy-Charts-Wochen; die regionalen Batteriewerte sind daraus abgeleitete Modelle.

„Am jeweiligen Messort“ ist ausschließlich den ursprünglichen Messkampagnen zugeordnet. Die neuen Freiburger Frequenzdaten werden keinem fiktiven Messort in Mainz oder Bonn zugewiesen. Die expliziten Quellen „Region Mainz“ und „Region Bonn“ können zum Vergleich weiterhin ausgewählt werden.

## Reproduktion

Optional für die Datenaufbereitung: Python mit NumPy und DuckDB. Für den normalen GUI-Start werden diese Pakete nicht benötigt.

1. `python tools/vergleichsmonate.py` importiert Frequenz und Marktwerte mit Cache.
2. `python -c "from bonn_quellen import weather,batteries,BONN,MAINZ; weather(BONN); weather(MAINZ); batteries(BONN); batteries(MAINZ)"` aktualisiert die expliziten Regionalmodelle; die zugehörigen lokalen Weeter-MaStR-Dateien müssen vorhanden sein.
3. Nach der Aufbereitung den GUI-Build und dessen Datendateien aktualisieren.
4. `python tools/vergleichsmonate_pruefen.py` prüft Abdeckung, die unveränderten eigenen Messwerte und eine unabhängige OLS-Nachrechnung.

Nach einem neuen Rohdatenabruf stellt `python tools/frequenz_aufbereiten.py` die 1-Minuten-Anzeige aus den gecachten Sekundenwerten und den originalen Fluke-Archiven her. Mit `--minutes 3` lässt sich der frühere 3-Minuten-Stand reproduzieren. Das Skript erhält die bisherigen Viertelstundenmittel und Steigungen; die unabhängigen Vergleichsauswertungen lesen weiterhin die gespeicherten Viertelstundenmittel.
