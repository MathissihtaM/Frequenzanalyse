# Vergleich der bisherigen Korrelationen

Alle Werte sind Pearson-r. Zielgröße der sechs GUI-Vorlagen ist die OLS-Frequenzsteigung in festen Viertelstunden, anschließend rückwärts gleitendes Stundenmittel (einschließlich beider Fenstergrenzen). Die Marktgröße wird rückwärts differenziert. Für PV, Wind+PV und Residuallast werden **beide** Quellen abschließend auf 06:00 ≤ Ortszeit < 20:00 in Europe/Berlin eingeschränkt. Keine Variation der Fensterlängen, keine Optimierung anhand der neuen Monate.

| Marktgröße | Mainz · Okt. 2026 | Bonn · Nov. 2026 | Juli 2025 | Oktober 2025 | Juli 2026 |
|---|---:|---:|---:|---:|---:|
| Δ PV | 0.7544 | 0.5837 | 0.80049 | 0.68062 | 0.82785 |
| Δ Wind + PV | 0.70127 | 0.53242 | 0.83896 | 0.56475 | 0.81296 |
| Δ Biomasse | -0.66652 | -0.68037 | -0.75159 | -0.73807 | -0.62163 |
| Δ Erdgas | -0.55278 | -0.39159 | -0.58821 | -0.58328 | -0.53491 |
| Δ Day-Ahead-Preis | -0.41828 | -0.37287 | -0.60027 | -0.19417 | -0.36227 |
| Δ Residuallast | -0.63438 | -0.28238 | -0.85528 | -0.71635 | -0.77341 |

## Tagesprofil-Kontrolle

Für jedes Paar und jeden Monat wird aus den zeitgleich gültigen Werten das mittlere Profil pro lokaler Viertelstunde bestimmt und von beiden Quellen abgezogen. Dadurch werden gemeinsame tägliche Muster entfernt; dies ist eine ergänzende Robustheitsprüfung, kein Kausalitätsnachweis.

| Marktgröße | Mainz · Okt. 2026 | Bonn · Nov. 2026 | Juli 2025 | Oktober 2025 | Juli 2026 |
|---|---:|---:|---:|---:|---:|
| Δ PV | 0.42761 | 0.47536 | 0.22682 | 0.44235 | 0.078212 |
| Δ Wind + PV | 0.42228 | 0.45459 | 0.26241 | 0.34877 | -0.0081041 |
| Δ Biomasse | -0.1173 | 0.011008 | -0.21954 | -0.2901 | -0.0070478 |
| Δ Erdgas | -0.191 | -0.11644 | -0.12756 | -0.23416 | 0.03263 |
| Δ Day-Ahead-Preis | -0.21468 | -0.12052 | -0.14162 | -0.08878 | -0.096726 |
| Δ Residuallast | -0.31474 | -0.12535 | -0.32334 | -0.42113 | -0.03326 |

## Umfang und Ergebnis

- Sechs unterschiedliche GUI-Vorlagen in fünf Zeiträumen: 30 Auswertungen. Die neu berechneten Mainz-/Bonn-Werte reproduzieren die bisherigen Vorlagenwerte bis auf Rundung.
- Zusätzlich 42 früher ausgewählte starke Operator-/Quellvarianten aus dem ursprünglichen Ranking (|r| ≥ 0,3 in Mainz und Bonn, gleiches Vorzeichen), jeweils in den fünf Zeiträumen: 210 Auswertungen.
- Von diesen 42 Varianten erreichen 29 in allen drei neuen Monaten |r| ≥ 0,3 mit konsistentem Vorzeichen; 22 erreichen dort jeweils |r| ≥ 0,5.
- Nach Tagesprofilabzug erreicht keine dieser Varianten in allen drei neuen Monaten |r| ≥ 0,3 (0 Fälle).
- Die 42 Varianten sind eng verwandt und keine 42 unabhängigen Befunde. Für ihre PV-haltigen Paare gilt jetzt durchgehend 6–20 Uhr, auch wenn das alte Ranking teilweise ganztägig war.

## Grenzen und Reproduktion

Keine p-Werte aus unabhängig angenommenen Viertelstunden: Rollfenster und Zeitreihen sind zeitlich abhängig. Juli 2026 enthält Frequenzlücken; nur zeitgleiche gültige Paare gehen ein. Ein Stundenmittel darf nur über tatsächlich vorhandene Punkte laufen, entsprechend der GUI. Die Quellen aus Freiburg unterscheiden sich vom eigenen Messgerät. Day-Ahead-Preise liegen im Juli 2025 stündlich, ab Oktober 2025 viertelstündlich vor; der Preisvergleich ist deshalb in seiner zeitlichen Auflösung eingeschränkt.

Die Hauptvorlagen verwenden direkt den Operatorcode und die Quellkonfigurationen der GUI. Für die zusätzlichen alten Varianten wird deren damalige Transformation auf die zusammengesetzte Marktzeitreihe angewendet; der Vorwärtsgradient nutzt den nächsten nativen Zeitpunkt (bei stündlichen Preisen eine Stunde). Die CSV enthält Vorzeichen, n, Filter und r vor/nach Tagesprofilabzug für jeden einzelnen Lauf.

Aus dem Verzeichnis `editor/web`: `node node_modules/tsx/dist/cli.mjs validate-comparison-correlations.ts`. Danach optional `python analysis/vergleichskorrelationen/bericht_erstellen.py` vom Projektverzeichnis aus. Die Rohreferenzen des früheren Rankings sind zur Reproduktion hier enthalten.
