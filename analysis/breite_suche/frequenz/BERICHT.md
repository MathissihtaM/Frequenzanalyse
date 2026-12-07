# Breite Frequenz-Marktdaten-Suche

169.620 gültige Monats-/Wochenberechnungen. 33.220 in vier Monaten auswertbare Kombinationen.
22 Frequenzgrößen und 63 Marktquellen mit je fünf festen Operatoren, fünf vordefinierte Zeitversätze.
Keine Frequenzsteigungen, kein Markt-Markt-Paar. Vorzeichen oder absolute Höhe der Korrelation sind gleichermaßen relevant.

## Methode

Frequenz aus Minutenmitteln, je 15-Minuten-Intervall nur bei allen 15 vorhandenen Werten. Zusätzlich Ausreißer-/Abweichungsbeträge, Quantile, 20-/50-mHz-Überschreitungsanteile, Streuung, Spannweite, Viertelstunden-/Stundenrampen-bereinigte Unruhe sowie genau ein festes Stundenfenster. Marktoperatoren: Wert, Differenz, Betrag der Differenz, Stundenmittel und Abweichung von diesem Stundenmittel. Keine Suche nach mehreren numerischen Fensterwerten, Schwellen oder Koeffizienten.

Roh-r und r nach Abzug des mittleren monatlichen Tagesprofils von beiden Reihen werden getrennt berechnet. PV-haltige Quellen: Frequenzzeitpunkt UND Marktzeitpunkt müssen jeweils zwischen 06 und 20 Uhr lokaler Zeit liegen. Keine Lückeninterpolation. CE-Quellen sind je Quelle feste, teilweise unterschiedliche Meldesummen. Zusätzliche CE-PV-/Wind-/Pumpspeicher-Last-Verhältnisse sind Näherungen mit abweichenden Meldefußabdrücken; die offiziellen gemeinsamen Mixsummen werden bevorzugt.

Zeitversätze: −60, −15, 0, +15, +60 Minuten. Positiv bedeutet MARKT NACH FREQUENZ, also keine voraussagende Marktgröße. Dadurch erkennbare Regel-/Meldeverzögerungen dürfen nicht als Ursache der vorhergehenden Frequenz interpretiert werden. Ranking nach schwächstem |r| der vier Monate bei gleichem Vorzeichen; zusätzlich Rangwert der beiden 2025-Monate. Kein unabhängiger Bestätigungstest: das ganze Screening wird explorativ ausgewertet. Für Topkandidaten zudem Tagesmittel-Kontrolle und getrennte Monatshälften.

## Führende vielfältige Kombinationen

| Markt | Operator | Frequenzgröße | Marktversatz min | Jul25 | Okt25 | Jul26 | Okt26 | Bonn |
|---|---|---|---:|---:|---:|---:|---:|---:|
| CE · Bilanzsaldo · gemeldete Gebiete | Differenz | Niveau | 0 | -0,27354 | -0,27347 | -0,24716 | -0,23164 | -0,18514 |
| CE · Bilanzsaldo · gemeldete Gebiete | Wert | Niveau · Mittel 1 h | 0 | -0,24285 | -0,26762 | -0,26722 | -0,23024 | -0,49646 |
| CE · Bilanzsaldo / Last | Differenz | Niveau | 0 | -0,26785 | -0,26407 | -0,25904 | -0,22695 | -0,17292 |
| CE · Bilanzsaldo · gemeldete Gebiete | Mittel 1 h | Niveau · Mittel 1 h | 15 | -0,23073 | -0,24654 | -0,26518 | -0,22687 | -0,50175 |
| CE · Bilanzsaldo / Last | Mittel 1 h | Niveau · Mittel 1 h | 15 | -0,22072 | -0,25925 | -0,24764 | -0,2183 | -0,46879 |
| CE · Bilanzsaldo / Last | Wert | Niveau · Mittel 1 h | 0 | -0,23652 | -0,27634 | -0,25631 | -0,21761 | -0,46312 |
| CE · Bilanzsaldo · gemeldete Gebiete | Mittel 1 h | Niveau · Mittel 1 h | 60 | -0,24307 | -0,25732 | -0,2306 | -0,20957 | -0,50349 |
| CE · Bilanzsaldo / Last | Mittel 1 h | Niveau · Mittel 1 h | 60 | -0,2336 | -0,2658 | -0,2184 | -0,20363 | -0,46697 |
| CE · Bilanzsaldo · gemeldete Gebiete | Differenz | Niveau ohne Stundenrampe | 0 | -0,2279 | -0,20233 | -0,22603 | -0,22126 | -0,14888 |
| CE · Bilanzsaldo · gemeldete Gebiete | Wert | Niveau · Mittel 1 h | -15 | -0,19732 | -0,22091 | -0,24811 | -0,20434 | -0,46862 |
| CE · Bilanzsaldo · gemeldete Gebiete | Differenz | Anteil über 50 Hz | 0 | -0,25084 | -0,22303 | -0,19799 | -0,19435 | -0,17238 |
| CE · Bilanzsaldo · gemeldete Gebiete | Wert | Niveau | 15 | -0,19376 | -0,21071 | -0,20322 | -0,20036 | -0,43913 |
| CE · Bilanzsaldo / Last | Differenz | Niveau ohne Stundenrampe | 0 | -0,21975 | -0,19295 | -0,23494 | -0,217 | -0,13599 |
| CE · Bilanzsaldo / Last | Wert | Niveau · Maximum 1 h | 0 | -0,19612 | -0,26655 | -0,20285 | -0,19182 | -0,39399 |
| CE · Bilanzsaldo / Last | Wert | Niveau · Mittel 1 h | -15 | -0,19099 | -0,23159 | -0,23175 | -0,19403 | -0,437 |
| NRV-Saldo · betrieblich | Differenz | Niveau | 0 | -0,19667 | -0,18672 | -0,20955 | -0,20348 | -0,16502 |

## Grenzen

Viele Kombinationen sind algebraisch oder zeitlich eng verwandt. Die Anzahl ist keine Zahl unabhängiger Hypothesentests. Gleitende Fenster und Zeitreihen sind autokorreliert. Hohe Einzelmonatswerte und gepoolte Standortwechsel sind keine belastbaren Replikationen. Frequenzdaten unterhalb einer Minute sind nicht enthalten. Rampenkontrollen entfernen lineare Komponenten, aber nicht jede wechselnde Fahrplanwirkung. Regel- und Bilanzgrößen sind selbst durch den Netzzustand beeinflusst. Keine Kausal- oder Echtzeitprognosebehauptung.

Dateien: `alle_ergebnisse.csv.gz` vollständig; `ranking.json.gz` alle Viermonatskombinationen; `auswahl.json` detaillierte Kontrollen; `provenienz.json` Quellenhashes und Suchumfang. Reproduktion: `.venv\Scripts\python.exe analysis\breite_suche\frequenz\suche.py`.
