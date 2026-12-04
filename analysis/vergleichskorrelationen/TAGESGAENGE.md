# Tagesgänge der vier Vergleichsmonate

Je Zeitreihe werden ausschließlich zeitgleiche gültige Paare zwischen 06:00 und 20:00 deutscher Ortszeit berücksichtigt. Jeder Punkt ist das arithmetische Mittel der Werte dieser Viertelstunde über die verfügbaren Tage. Es erfolgt keine zusätzliche Glättung. Die jeweils letzte dargestellte Uhrzeit ist 19:45.

- Änderungen: Beide Größen werden dem gleichen Block [t, t+15 min) zugeordnet. PV: P(t+15 min) minus P(t), nur bei unmittelbar benachbarten Zeitstempeln. Frequenz: OLS-Steigung durch die hoch aufgelösten Frequenzpunkte desselben Blocks. Für die separate Frequenzfigur wird die Steigung mit 15 min multipliziert und als Änderung in mHz/15 min gezeigt. Kein gleitendes Stundenmittel. Die Zeitachse bezeichnet den Blockbeginn; 19:45 meint 19:45–20:00.
- Die PV-Werte sind Viertelstundenaggregate; die Differenz zwischen benachbarten Aggregaten ist eine Rampennäherung. Sie ersetzt keine hoch aufgelöste Messung innerhalb des PV-Blocks. Die alte rückwärts verschobene Zuordnung ist hier korrigiert, die vorhandenen GUI-Vorlagen behalten ihre eingestellten Operatoren.
- Beträge: Erst Betrag jeder einzelnen Änderung, danach mittlerer Tagesgang. Das ist nicht der Betrag der gemittelten Kurve.
- Niveaus: Mittlere PV-Leistung in MW und mittlere Frequenz in Hz, ohne Differenzoperator. Die zugehörigen Pearson-r-Werte stehen in tagesgaenge_korrelationen.json; sie beziehen sich auf sämtliche Einzelpaare, nicht auf die 56 Tagesprofilpunkte.

Oktober 2026 umfasst die vorhandene Mainz-Messreihe vom 1.–30. Oktober. Die drei anderen Frequenzmonate stammen von Energy-Charts / Fraunhofer ISE Freiburg. Im Juli 2026 fehlen Frequenzblöcke; dieselben Zeitpunkte werden auch für PV ausgelassen. n je Uhrzeit steht in tagesgaenge.csv. Die beiden separaten Figuren besitzen je eine einheitliche Y-Skala über alle Monate. Die ältere kombinierte Figur nutzt zwei Y-Achsen mit unterschiedlichen Einheiten. Die ausgewiesenen Monatskorrelationen basieren auf den einzelnen synchronisierten Viertelstundenpaaren; Korrelationen der nur 56 Tagesprofilpunkte sind separat als r_mean_daily_profiles gespeichert.

## Korrelation mit gleicher Blockzuordnung

| Monat | Pearson r | n |
|---|---:|---:|
| Juli 2025 | 0.64919 | 1735 |
| Oktober 2025 | 0.60676 | 1736 |
| Juli 2026 | 0.75491 | 1680 |
| Oktober 2026 · 1.–30. | 0.70065 | 1680 |
