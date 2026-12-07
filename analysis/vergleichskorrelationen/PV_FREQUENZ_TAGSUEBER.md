# PV-Änderung und Frequenz während tatsächlicher PV-Erzeugung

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
| Juli 2025 | 1836 | 0,30934 | 0,17172 | -0,00096837 | -0,059042 bis 0,067296 |
| Oktober 2025 | 1210 | 0,56877 | 0,28523 | 0,10805 | 0,029503 bis 0,19839 |
| Juli 2026 | 1798 | 0,37815 | 0,19604 | 0,0050424 | -0,069338 bis 0,079565 |
| Oktober 2026 · 1.–30. | 1183 | 0,65528 | 0,30911 | 0,13064 | 0,014390 bis 0,23768 |

![Mittlere Tagesprofile](pv_frequenz_tagesprofile.png)

![Einzelne Viertelstunden vor und nach Bereinigung](pv_frequenz_korrelationen.png)

Die Ähnlichkeit ist auch in der Korrelation der Einzelwerte vorhanden, aber überwiegend durch den gemeinsamen Tagesverlauf getragen. Im Juli verschwindet der Zusammenhang nach Tagesprofilabzug praktisch. Im Oktober bleibt ein schwacher positiver Rest. Die Bootstrap-Intervalle umfassen im Juli null, im Oktober knapp nicht; daraus folgt weder ein starker noch ein ursächlicher PV-Effekt.

## Robustheit und Abgrenzung zur Frequenzsteigung

| Monat | Bereinigtes r: PV > 1000 MW | Bereinigtes r: zentrierte PV-Änderung, > 500 MW | r PV-Änderung ↔ Frequenzsteigung | Dasselbe nach Tagesprofilabzug |
|---|---:|---:|---:|---:|
| Juli 2025 | 0,0029993 | 0,011745 | 0,64918 | 0,10989 |
| Oktober 2025 | 0,10342 | 0,12057 | 0,70806 | 0,22206 |
| Juli 2026 | 0,0042269 | 0,028556 | 0,75298 | 0,024435 |
| Oktober 2026 · 1.–30. | 0,13197 | 0,13169 | 0,79100 | 0,24760 |

Das Ergebnis für das Frequenzniveau ändert sich durch die beiden Kontrollrechnungen qualitativ nicht. Die deutlich höheren Rohkorrelationen von PV-Änderung mit **Frequenzsteigung** betreffen eine andere Größe; auch sie fallen nach Tagesprofilabzug deutlich ab.

Die zulässigen Viertelstunden reichen über den Monat insgesamt im Juli ungefähr von 05:30 bis 20:45, im Oktober von 07:15 bis 18:15 Ortszeit; das sind keine täglich identischen Grenzen. Tage und Viertelstunden werden anhand ihrer tatsächlichen Erzeugung ausgewählt. Randpositionen mit wenigen Tagen stehen in der CSV, sind aber aus Tagesprofilplot und Profil-r ausgeschlossen.

## Reproduktion und Dateien

` .\.venv\Scripts\python.exe analysis/vergleichskorrelationen/pv_frequenz_tagsueber.py ` aus dem Projektverzeichnis (NumPy, Matplotlib, IANA-Zeitzonen).

- `pv_frequenz_tagsueber.json`: Kennzahlen beider Schwellen, Zuordnungskontrolle, Bootstrap und Vergleich mit Frequenzsteigung.
- `pv_frequenz_tagsueber_punkte.csv`: Alle Einzelpunkte des 500-MW-Filters vor und nach Bereinigung.
- `pv_frequenz_tagsueber_profile.csv`: Tagesprofilmittel und Zahl beitragender Tage je Position.
- Beide Figuren als PNG und SVG. Die Rechenwerte bleiben ungerundet; angezeigte Zahlen haben fünf signifikante Stellen.
