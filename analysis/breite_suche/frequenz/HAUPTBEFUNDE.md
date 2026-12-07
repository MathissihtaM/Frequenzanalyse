# Frequenz: Hauptbefunde und stärkere Einzelmonate

**Keine Kombination erreicht nach Tagesprofilbereinigung durchgängig |r| ≥ 0,3 in allen vier Monaten.** Dies gilt sowohl für die Nullversatzsuche als auch für alle fünf vordefinierten Zeitversätze. Einzelne Monate und die kurze Bonner Woche liefern dennoch höhere Werte; sie werden unten transparent gezeigt.

## Vielfältige Nullversatzkandidaten

| Markt | Operator | Frequenzgröße | Jul25 | Okt25 | Jul26 | Okt26 | Bonn |
|---|---|---|---:|---:|---:|---:|---:|
| CE · Bilanzsaldo · gemeldete Gebiete | Differenz | Niveau | -0,27354 | -0,27347 | -0,24716 | -0,23164 | -0,18514 |
| NRV-Saldo · betrieblich | Differenz | Niveau | -0,19667 | -0,18672 | -0,20955 | -0,20348 | -0,16502 |
| CE · Ausgleichsenergie · Preisindex Überschuss | Abweichung vom Stundenmittel | Niveau | -0,17707 | -0,28348 | -0,22834 | -0,18815 | -0,18299 |
| CE · pumpspeicher-lastanteil | Betrag der Differenz | Unruhe ohne Stundenrampe | 0,16672 | 0,15198 | 0,15275 | 0,2858 | 0,11314 |
| CE · Wind gesamt · gemeldet | Differenz | Median | 0,13051 | 0,13166 | 0,12953 | 0,13314 | 0,043542 |
| CE · Energiespeicher B25 · gemeldet | Wert | Niveau · Mittel 1 h | -0,17228 | -0,15877 | -0,16407 | -0,12922 | -0,25707 |
| CE · Synchronmaschinen / Last · Näherung | Differenz | Niveau | -0,12863 | -0,21483 | -0,13311 | -0,21991 | -0,11347 |
| CE · Wind an Land · gemeldet | Differenz | Median | 0,11956 | 0,12638 | 0,13344 | 0,12666 | 0,0042566 |
| CE · wind-lastanteil | Differenz | Median | 0,13503 | 0,11819 | 0,14725 | 0,12851 | 0,032682 |
| CE · Gas, Kohle und Biomasse / Last · Meldedaten | Differenz | Niveau | -0,11303 | -0,12433 | -0,13088 | -0,17199 | -0,063689 |

## Vertiefte Kontrollen

Alle Werte unten haben das mittlere lokale Tagesprofil beider Reihen entfernt. PV-haltige Paare sind auf beiden Zeitachsen auf 06–20 Uhr begrenzt. Die Kontroll-JSON enthält zusätzlich Abzug individueller Tagesmittel, erste/zweite Monatshälfte, 95%-Tages-Blockbootstrap und Oktober-2026-Sensitivität vor der Zeitumstellung.

| Kandidat | Jul25 | Okt25 | Jul26 | Okt26 | Bonn |
|---|---:|---:|---:|---:|---:|
| CE Residuallast / Streuung | 0,30669 | 0,47924 | -0,049925 | 0,55825 | 0,51205 |
| CE Residuallast / rampenfreie Unruhe | 0,26698 | 0,35827 | -0,0044118 | 0,43979 | 0,45487 |
| CE Pumpspeicher / rampenfreie Unruhe | 0,15974 | 0,17494 | 0,095904 | 0,30058 | 0,083912 |
| CE Bilanzsaldo / mittlere Frequenz | -0,24285 | -0,26762 | -0,26722 | -0,23024 | -0,49646 |
| DE PV / Streuung | 0,17508 | 0,10257 | 0,044299 | 0,22111 | 0,37048 |
| Bonn-Einzelbefund Wind+PV | 0,13295 | 0,04611 | 0,13844 | 0,029204 | 0,62093 |

Die höhere Korrelation der Residuallaständerungen mit geglätteter Frequenzstreuung variiert deutlich zwischen den Monaten. Nach Entfernung der individuell linearen Viertelstundenrampen bleibt in beiden Oktobermonaten ein klarer Zusammenhang übrig; im Juli 2026 verschwindet er vollständig. Er wird daher als saisonaler bzw. zeitabhängiger Kandidat geführt, nicht als ganzjährig replizierter Zusammenhang. Die Kontrolle entfernt lineare Rampen, aber nicht jede nichtlineare oder wechselnde Fahrplanwirkung. Die hohe Wind/PV-Korrelation in Bonn stammt aus nur einer Woche, sinkt beim zusätzlichen Abzug individueller Tagesmittel auf 0,12949 und bleibt in den vier Monatsreihen schwach.

Die vollständige Suche enthält 169.620 Berechnungen, 33.220 Viermonatskombinationen. Alle Zahlen sind explorativ; verwandte Operatoren, überlappende Fenster und Zeitversätze sind keine unabhängigen Versuche. Primäre Nullversatzrangfolge: `nullversatz_ranking.json.gz`. Unabhängig nachgerechnete Kontrollen: `kontrollen.json`. Reproduktion nach der Hauptsuche: `.venv\Scripts\python.exe analysis\breite_suche\frequenz\kontrollen.py`.
