# Tagesgänge der vier Vergleichsmonate

Je Zeitreihe werden ausschließlich zeitgleiche gültige Paare zwischen 06:00 und 20:00 deutscher Ortszeit berücksichtigt. Jeder Punkt ist das arithmetische Mittel der Werte dieser Viertelstunde über die verfügbaren Tage. Es erfolgt keine zusätzliche Glättung. Die jeweils letzte dargestellte Uhrzeit ist 19:45.

- Änderungen: PV rückwärts differenziert zwischen unmittelbar benachbarten Viertelstundenwerten (wie die bisherige Vorlage). Frequenz: OLS-Steigung innerhalb des mit der Uhrzeit beginnenden festen Viertelstundenblocks, aus den hoch aufgelösten Messpunkten; Einheit mHz/min. Die PV-Differenz bezieht sich damit auf die vorangehende Viertelstunde, die Frequenzsteigung auf den beginnenden Block, entsprechend der bisherigen Korrelation. Kein gleitendes Stundenmittel.
- Beträge: Erst Betrag jeder einzelnen Änderung, danach mittlerer Tagesgang. Das ist nicht der Betrag der gemittelten Kurve.
- Niveaus: Mittlere PV-Leistung in MW und mittlere Frequenz in Hz, ohne Differenzoperator. Die zugehörigen Pearson-r-Werte stehen in tagesgaenge_korrelationen.json; sie beziehen sich auf sämtliche Einzelpaare, nicht auf die 56 Tagesprofilpunkte.

Oktober 2026 umfasst die vorhandene Mainz-Messreihe vom 1.–30. Oktober. Die drei anderen Frequenzmonate stammen von Energy-Charts / Fraunhofer ISE Freiburg. Im Juli 2026 fehlen Frequenzblöcke; dieselben Zeitpunkte werden auch für PV ausgelassen. n je Uhrzeit steht in tagesgaenge.csv. Die beiden Y-Achsen haben unterschiedliche Einheiten und unabhängig gewählte Skalen; ähnliche Kurvenhöhen bedeuten keine gleiche Änderungsstärke.
