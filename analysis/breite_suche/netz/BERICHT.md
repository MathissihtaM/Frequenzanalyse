# Zusammenhänge zwischen lokalen Netzdaten

1730 Quell-/Operator-/Kampagnenberechnungen; 390 Paare in beiden Langzeitkampagnen auswertbar. Keine Marktdaten und keine Frequenzsteigungen.

**Die hohen beständigen Korrelationen betreffen THD W und einzelne Leistungsharmonische; wegen der möglichen Teil-Ganzes-Beziehung sind das keine unabhängigen neuen Netzbefunde.** THD W gegen |H5|: r = 0,64403 in Mainz und 0,30940 in Bonn; THD W gegen |H7|: 0,30119 und 0,50725. Ohne diese Familie liegt das stärkste über beide Standorte beständige Paar nur bei etwa 0,111: Änderung der Spannung gegen Änderung von H5. Kein starker Frequenz-Harmonischen-Zusammenhang repliziert über beide Messorte.

## Methodik und Grenzen

Mainz Oktober 2026 und Bonn 9.–15. November werden separat ausgewertet. Keine Vermischung der Standorte. Hn sind signierte **Leistungsharmonische L1N in Prozent**, nicht automatisch Spannungs-/Stromharmonische. THD heißt im Export **THD W L1N**, Einheit bleibt ungeklärter Exportwert; keine Umdeutung zu Spannungs-THD. H1 ist je Standort konstant (Mainz −100, Bonn +100) und wird ausgeschlossen. Konstante und sehr spärliche Kanäle (<10 verschiedene Viertelstundenwerte oder <5% nonzero) werden pro Kampagne ausgeschlossen. Dadurch stehen H3 nur in Mainz und H11/H13/H17/H19 nur in Bonn sinnvoll zur Verfügung.

Feste Operatoren für Harmonik/Spannung/THD: Wert, Betrag, Rückwärtsdifferenz, Betrag der Differenz, ein einziges vollständiges 1h-Mittel (vier Viertelstunden). Frequenzkennzahlen aus 15 vollständigen Minutenmitteln: Niveau, mittlerer Abweichungsbetrag, Streuung sowie Unruhe nach Entfernung individueller linearer 15min-/Stundenrampen. Keine Frequenzdifferenzen, Lags oder Parameteroptimierung. Alle Zeitpunkte direkt gepaart, keine Interpolation.

r_clean entfernt von BEIDEN Reihen das mittlere lokale Tagesprofil und individuelle Tagesmittel (iterierte additive Zwei-Wege-Bereinigung bei Lücken). r_clock/r_day prüfen die Kontrollen separat. Vorzeichenbeständigkeit wird auch in beiden zeitlichen Kampagnenhälften kontrolliert. Ausgewählte 95%-Intervalle resampeln ganze lokale Tage, mit erneuter Anpassung beider Effekte. Bonn enthält nur sieben Tage: externe Replikation bleibt schwach. Mehrfachsuche und Autokorrelation erlauben keine unbereinigten iid-p-Werte. Die Intervalle korrigieren nicht für die Auswahl der besten Paare.

THD gegen einzelne Harmonische kann eine Teil-Ganzes-Beziehung sein und ist ausdrücklich keine unabhängige Entdeckung. Die gemeinsamen lokalen Verbraucher/Messanordnung können Harmonische und Spannung zusammen beeinflussen; daraus folgt kein Verhalten des gesamten Verbundnetzes. Schwankungen unterhalb einer Minute sind in Frequenz-Minutenmitteln nicht enthalten. Oktober-DST: Gerätezeit ist mit festem UTC+02 importiert; Sensitivität bis einschließlich 24. Oktober steht in r_before_dst.

## Beständigste Quellpaare über beide Standorte

| Größe A | Op. A | Größe B | Op. B | r Mainz | r Bonn | gleiche Vorzeichen in allen Hälften |
|---|---|---|---|---:|---:|---|
| THD W L1N | Wert | Leistungsharmonische H5 | Betrag | 0,64403 | 0,3094 | ja |
| THD W L1N | Wert | Leistungsharmonische H7 | Betrag | 0,30119 | 0,50725 | ja |
| Spannung L1–N | Differenz | Leistungsharmonische H5 | Differenz | 0,111 | 0,11228 | ja |
| Spannung L1–N | Wert | Leistungsharmonische H7 | Betrag | 0,069711 | 0,16573 | nein |
| Spannung L1–N | Mittel 1 h | Frequenzniveau | Wert | 0,073892 | 0,063724 | nein |
| Leistungsharmonische H5 | Differenz | Leistungsharmonische H7 | Differenz | 0,061375 | 0,26354 | ja |
| Spannung L1–N | Betrag der Differenz | THD W L1N | Wert | -0,054211 | -0,077659 | ja |
| Leistungsharmonische H5 | Betrag | Frequenzbetrag | Wert | -0,043395 | -0,10579 | nein |
| THD W L1N | Differenz | Frequenzniveau ohne Stundenrampe | Wert | 0,036201 | 0,055576 | nein |
| Spannung L1–N | Differenz | Frequenzniveau ohne Stundenrampe | Wert | 0,02993 | 0,12713 | ja |

## Nur in einer Kampagne führend

### Mainz Oktober

| A | Op. A | B | Op. B | r roh | r bereinigt |
|---|---|---|---|---:|---:|
| THD W L1N | Mittel 1 h | Leistungsharmonische H5 | Mittel 1 h | -0,87615 | -0,68563 |
| THD W L1N | Mittel 1 h | Leistungsharmonische H7 | Mittel 1 h | -0,33458 | -0,3152 |
| THD W L1N | Differenz | Leistungsharmonische H3 | Differenz | -0,1568 | -0,18041 |
| Leistungsharmonische H3 | Wert | Leistungsharmonische H5 | Mittel 1 h | -0,28802 | -0,16885 |
| Spannung L1–N | Mittel 1 h | Leistungsharmonische H3 | Wert | 0,21231 | 0,12024 |
| Leistungsharmonische H3 | Mittel 1 h | Frequenzstreuung | Wert | -0,099458 | 0,1164 |
### Bonn November

| A | Op. A | B | Op. B | r roh | r bereinigt |
|---|---|---|---|---:|---:|
| THD W L1N | Mittel 1 h | Leistungsharmonische H11 | Mittel 1 h | 0,8438 | 0,85227 |
| THD W L1N | Differenz | Leistungsharmonische H5 | Differenz | 0,54479 | 0,56153 |
| THD W L1N | Differenz | Leistungsharmonische H13 | Differenz | 0,60919 | 0,55297 |
| THD W L1N | Mittel 1 h | Leistungsharmonische H7 | Mittel 1 h | 0,7742 | 0,53893 |
| Leistungsharmonische H17 | Mittel 1 h | Leistungsharmonische H19 | Mittel 1 h | 0,48589 | 0,48889 |
| Leistungsharmonische H11 | Differenz | Leistungsharmonische H13 | Differenz | 0,52373 | 0,48712 |

Reproduktion ab Projektwurzel: `.venv\Scripts\python.exe analysis\breite_suche\netz\suche.py`. `audit.json` enthält sämtliche Kanäle samt Ausschlussgrund; `ergebnisse.csv/json` alle Kontrollen; `ranking.json` das zweikampagnige Ranking; `auswahl.json` Kandidaten mit Tages-Blockbootstrap; `einzelkampagnen.json` auch nur lokal auffällige Kandidaten. `pruefen.py` kontrolliert Input-Hashes und rekonstruiert ausgewählte Zwei-Wege-Korrelationen unabhängig per gemeinsamer Kleinste-Quadrate-Anpassung; `pruefung.json` dokumentiert die Übereinstimmung.
