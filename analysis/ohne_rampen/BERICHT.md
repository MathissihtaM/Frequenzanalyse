# Frequenz und Markt: erneute Suche ohne Steigungsgrößen

15.040 Monats-/Wochenberechnungen; 2.944 über alle vier Monate auswertbare Paare. 55 Marktquellen einschließlich sechs fest definierter Summen/Anteile; sieben feste Marktoperatoren × acht Frequenzgrößen. Keine Markt-Markt-Paare.

**Kein Paar erreicht nach Tagesprofilbereinigung in allen vier Monaten |r| ≥ 0,3 bei gleichem Vorzeichen.** Am beständigsten sind Änderungen des deutschen NRV-Saldos bzw. des europäischen gemeldeten Bilanzsaldos gegenüber dem Frequenzniveau. Nach Entfernung der individuellen Stundenrampen bleiben diese Beziehungen erhalten, aber moderat. Bilanz- und Regelgrößen reagieren selbst auf den Netzzustand; daraus folgt kein unabhängiger kausaler Einfluss auf die Frequenz.

## Methode

Nur lokale Daten. Gleichzeitige feste 15-Minuten-Intervalle, jeweils Mittel aus allen 15 vorhandenen Frequenz-Minutenmitteln. Keine Frequenzsteigungen, Frequenzdifferenzen oder gespeicherten Blocksteigungen. Marktoperatoren: Wert, Betrag, Rückwärtsdifferenz, Betrag der Differenz, Mittel/Minimum/Maximum eines einzigen festen Stundenfensters (vier vollständige Viertelstunden). Marktdifferenzen vergleichen benachbarte Intervalle, sind keine OLS-Steigungen. Keine Fenster-, Schwellen- oder Lagoptimierung.

Für jedes Paar und jeden Monat wird von BEIDEN Reihen das mittlere lokale Tagesprofil (96 Viertelstundenpositionen) abgezogen. Zusätzlich ausgewiesene Stundenkontrolle entfernt die vier Positionen innerhalb der Stunde. Frequenzniveau, absoluter Mittelwert, mittlerer Betrag, Streuung und Spannweite werden aus Minutenmitteln berechnet. Für zwei zusätzliche Frequenzgrößen wird aus JEDER vollständigen Stunde der individuelle lineare Trend samt Mittelwert entfernt; anschließend werden die verbleibenden Viertelstundenmittel bzw. RMS-Werte gebildet. Eine weitere Unruhegröße entfernt die individuelle Gerade separat in jeder Viertelstunde. `r_within_day` entfernt zusätzlich zum Tagesprofil die individuellen Tagesmittel beider Reihen (iterierte Zwei-Wege-Bereinigung bei Lücken). Dieser strenge Kontrollschritt entfernt auch echte langsame Netzsignale. Nichtlineare oder täglich wechselnde Fahrplanrampen sind damit nicht vollständig ausgeschlossen.

PV-haltige Quellen (einschließlich Residuallast/Umrichteranteil) beschränken beide Seiten auf 06:00 ≤ Europe/Berlin < 20:00. Keine Interpolation fehlender Werte. Gröbere europäische Originalintervalle sind bereits als konstante Intervallwerte hinterlegt; zusätzliche Viertelstunden sind keine unabhängigen Messungen.

Ranking: kleinstes absolutes bereinigtes r der vier Monate bei gleichem Vorzeichen, keine gepoolte Korrelation. Bonn November ist eine zusätzliche einwöchige Kontrolle, kein gleichwertiger voller Vergleichsmonat. Die Auswahl zeigt pro Region fünf verschiedene führende Quell-/Frequenz-Paare sowie den stärksten Kandidaten nach individueller Viertelstundenbereinigung; verwandte Größen sind nicht unabhängig.

## Führende Kandidaten

| Region / Markt | Operator | Frequenzgröße | Jul 25 | Okt 25 | Jul 26 | Okt 26 | Bonn Nov |
|---|---|---|---:|---:|---:|---:|---:|
| DE · NRV-Saldo · betrieblich | Differenz | Frequenzniveau | -0,19667 | -0,18672 | -0,20955 | -0,20348 | -0,16502 |
| DE · NRV-Saldo · qualitätsgesichert | Differenz | Frequenzniveau | -0,19514 | -0,18436 | -0,20928 | -0,20143 | -0,17652 |
| DE · NRV-Saldo · betrieblich | Differenz | Niveau ohne Stundenrampe | -0,18176 | -0,19563 | -0,1993 | -0,21773 | -0,24393 |
| DE · NRV-Saldo · qualitätsgesichert | Differenz | Niveau ohne Stundenrampe | -0,17951 | -0,19524 | -0,19941 | -0,20996 | -0,26027 |
| DE · Pumpspeicher · Erzeugung | Betrag der Differenz | Frequenzspannweite | 0,11442 | 0,097935 | 0,13776 | 0,24093 | 0,064043 |
| DE · Pumpspeicher · Erzeugung | Betrag der Differenz | Unruhe ohne Viertelstundenrampe | 0,12756 | 0,094164 | 0,12781 | 0,20231 | -0,015441 |
| CE · Bilanzsaldo · gemeldete Gebiete | Differenz | Frequenzniveau | -0,27354 | -0,27347 | -0,24716 | -0,23164 | -0,18514 |
| CE · Bilanzsaldo · gemeldete Gebiete | Differenz | Niveau ohne Stundenrampe | -0,2279 | -0,20233 | -0,22603 | -0,22126 | -0,14888 |
| CE · Ausgleichsenergie · Preisindex Überschuss | Differenz | Frequenzniveau | -0,22398 | -0,23838 | -0,20726 | -0,16419 | -0,21607 |
| CE · Ausgleichsenergie · Preisindex Überschuss | Differenz | Niveau ohne Stundenrampe | -0,16744 | -0,17582 | -0,16183 | -0,15539 | -0,25588 |
| CE · Pumpspeicher · Erzeugung · gemeldet | Betrag der Differenz | Unruhe ohne Stundenrampe | 0,16842 | 0,14718 | 0,14902 | 0,27274 | 0,10593 |
| CE · Pumpspeicher · Erzeugung · gemeldet | Betrag der Differenz | Unruhe ohne Viertelstundenrampe | 0,12896 | 0,12435 | 0,12601 | 0,21951 | 0,026064 |

## PV und Einzelmonate

Beständigstes PV-haltiges Paar: CE · Wind und PV / Last · Meldedaten · Differenz gegen Frequenzniveau. Bereinigte Monatswerte: 0,10589, 0,22496, 0,13957, 0,24175. Damit kein über alle vier Monate starker PV-Befund.

Höchster absoluter Einzelmonatswert: Oktober 2026 · CE · Residuallast · Meldedaten · Betrag der Differenz gegen Unruhe ohne Stundenrampe, r = 0,35566. Ein Einzelmonat wird nicht als replizierter Zusammenhang bewertet.

## Europa ohne deutschen Anteil

Zur Kontrolle wird der deutsche A86/A19-Bilanzsaldo aus denselben vier Regelzonen und derselben Definition wie in der CE-Summe subtrahiert; der betriebliche NRV wird dafür ausdrücklich nicht als Ersatz verwendet. Alle drei Varianten werden auf identischen Zeitpunkten verglichen. Die CE-Bilanzsumme deckt 19 gemeldete Gebiete ab, nicht das vollständige physikalische Verbundnetz.

| CE ohne Deutschland | Jul 25 | Okt 25 | Jul 26 | Okt 26 | Bonn Nov |
|---|---:|---:|---:|---:|---:|
| Δ Bilanzsaldo ↔ Frequenzniveau | -0,20843 | -0,20998 | -0,17146 | -0,14904 | -0,1223 |
| zusätzlich individuelle Stundenrampe entfernt | -0,15617 | -0,12443 | -0,15072 | -0,13299 | -0,031642 |

Der europäische Zusammenhang ist damit nicht ausschließlich eine Wiederholung des deutschen Signals. Ohne Deutschland und nach Stundenrampenbereinigung ist er jedoch deutlich schwächer. Reproduktion: `.venv\Scripts\python.exe analysis\ohne_rampen\ce_ohne_de.py`; `--prepare-input` rekonstruiert den mitgelieferten normierten deutschen Eingang aus dem vorhandenen lokalen Abrufcache.

## Unsicherheit und Grenzen

Die JSON-Auswahl enthält 95%-Intervalle eines Tages-Blockbootstraps (1.000 Wiederholungen, Tagesprofile dabei jedes Mal neu angepasst). Das berücksichtigt die Abhängigkeit innerhalb eines Tages, aber keine längerfristige Autokorrelation oder Auswahlverzerrung durch die Suche. Alle Ergebnisse sind explorativ; auch gleichgerichtete Monatswerte sind kein Kausalnachweis.

Oktober 2026: Die Fluke-Gerätezeit wurde mit festem UTC+02 importiert; der tatsächliche Zeitbezug nach der Zeitumstellung ist ungeklärt. Deshalb enthält jede Oktober-Zeile zusätzlich eine Sensitivität nur bis einschließlich 24. Oktober. Europäische Quellen sind verfügbare Meldesummen, nicht überall vollständige physikalische Verbundnetzwerte; Türkei, Ukraine und Nordafrika bleiben ausgeschlossen. Preisreihen sind gewichtete Preisindizes und keine Preissummen. CE-Bilanzsaldo ist kein direktes gesamteuropäisches Pendant zum deutschen NRV.

## Dateien

`ergebnisse.csv/json`: sämtliche Berechnungen inklusive Roh-r, Stundenkontrolle, Tagesprofilkontrolle, Stichprobengröße und DST-Sensitivität. `ranking.json`: vollständige Viermonatsrangfolge. `auswahl.json`: diverse Spitzengruppe mit Tages-Blockbootstrap. `provenienz.json`: SHA-256 der verwendeten Daten und Einstellungen. `vergleich.png/svg`, `de_punkte.png`, `ce_punkte.png`: Grafiken.

Reproduktion ab Projektwurzel: `.venv\Scripts\python.exe analysis\ohne_rampen\suche.py`.

Die Frequenzkennzahlen beruhen auf Minutenmitteln; Schwankungen unterhalb einer Minute werden damit nicht erfasst. Die X-Achsen der Streudiagramme zeigen Änderungen der Bilanz-/NRV-Leistung in MW, die Y-Achsen Frequenzabweichungen in mHz. Validierung: `pruefen.py` vergleicht alle verwendeten Zeitabschnitte mit den bereits versionierten GUI-Daten und berechnet den europäischen Hauptbefund unabhängig nach. Ergebnisse stehen in `pruefung.json`.
