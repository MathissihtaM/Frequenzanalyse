# FR: Marktdaten und physische Flüsse gegen lokale Harmonische

10128 Quell-/Operator-/Kampagnenberechnungen; dieselben festen Methoden wie in der BE-Untersuchung. Alle Zahlen sind explorativ. Messort (Mainz/Bonn) und Messmonat (Oktober/November) sind nicht getrennt identifizierbar.

## Primäre DE-Grenze: rohe und bereinigte Zusammenhänge

Positiv = DE→FR. Harmonikbetrag abs(Hn). Beide Reihen erhalten identische Zeitkontrollen; direkte gleichzeitige Werte ohne Glättung.

| Kanal | Flussgröße | Ort | n | roh | Tagesprofil entfernt | zusätzlich Tagesmittel entfernt | Tagesbootstrap 95 % |
|---|---|---|---:|---:|---:|---:|---|
| H3 | Wert | Mainz | 2880 | -0,15819 | -0,30451 | -0,17669 | [-0,27591; -0,061081] |
| H3 | Betrag | Mainz | 2880 | 0,1236 | 0,22303 | 0,078198 | [-0,0050061; 0,16928] |
| H5 | Wert | Mainz | 2880 | 0,31653 | 0,31278 | 0,3491 | [0,14839; 0,48708] |
| H5 | Betrag | Mainz | 2880 | -0,2115 | -0,20672 | -0,065286 | [-0,18734; 0,054237] |
| H7 | Wert | Mainz | 2880 | -0,036528 | -0,045396 | -0,051926 | [-0,16635; 0,060354] |
| H7 | Betrag | Mainz | 2880 | -0,067332 | -0,059053 | -0,010828 | [-0,14851; 0,1329] |
| THD | Wert | Mainz | 2880 | 0,22014 | 0,21689 | 0,21598 | [0,029076; 0,38011] |
| THD | Betrag | Mainz | 2880 | -0,18411 | -0,1908 | -0,055248 | [-0,15646; 0,049464] |
| H5 | Wert | Bonn | 672 | 0,27507 | 0,25872 | -0,022639 | [-0,40945; 0,58597] |
| H5 | Betrag | Bonn | 672 | -0,46311 | -0,44998 | -0,24638 | [-0,4947; -0,039771] |
| H7 | Wert | Bonn | 672 | -0,48547 | -0,65732 | -0,28845 | [-0,53821; -0,079852] |
| H7 | Betrag | Bonn | 672 | 0,49397 | 0,61911 | 0,22234 | [0,023924; 0,48438] |
| H11 | Wert | Bonn | 672 | -0,44776 | -0,47415 | 0,03122 | [-0,17139; 0,22344] |
| H11 | Betrag | Bonn | 672 | 0,47582 | 0,51144 | 0,12721 | [-0,089341; 0,37966] |
| H13 | Wert | Bonn | 672 | -0,44723 | -0,45966 | -0,09605 | [-0,38359; 0,20192] |
| H13 | Betrag | Bonn | 672 | 0,43248 | 0,50608 | 0,18117 | [-0,15926; 0,46567] |
| H17 | Wert | Bonn | 672 | 0,37213 | 0,41411 | -0,024626 | [-0,16923; 0,19098] |
| H17 | Betrag | Bonn | 672 | -0,24745 | -0,26908 | 0,057582 | [-0,073351; 0,20267] |
| H19 | Wert | Bonn | 672 | 0,12536 | 0,19609 | -0,16502 | [-0,35419; 0,12694] |
| H19 | Betrag | Bonn | 672 | -0,075423 | -0,14146 | 0,14498 | [-0,065503; 0,33237] |
| THD | Wert | Bonn | 672 | -0,42258 | -0,44408 | -0,087437 | [-0,28562; 0,10688] |
| THD | Betrag | Bonn | 672 | 0,32562 | 0,32643 | 0,080226 | [-0,13785; 0,37569] |

![Physische DE-Grenzflüsse und Harmonikbeträge](fluss_harmonische.png)

## Andere Landesmetriken: dieselben vergleichbaren Kanäle

| Landesmetrik | Marktoperator | Harmonik | Netzoperator | Mainz | Bonn |
|---|---|---|---|---:|---:|
| FR · Last | Wert | H5 | Betrag | 0,12346 | 0,037352 |
| FR · Last | Wert | H7 | Betrag | 0,1215 | 0,081302 |
| FR · Gas | Wert | H5 | Betrag | -0,1441 | -0,34643 |
| FR · Wind | Wert | H7 | Betrag | 0,082205 | -0,049578 |
| FR · PV/Last | Wert | H7 | Betrag | -0,06591 | 0,033467 |
| FR · Gas+Kohle+Biomasse/Last | Mittel 1h | H5 | Betrag | nicht auswertbar | -0,22232 |
| FR · Day-Ahead-Preis | Mittel 1h | H11 | Mittel 1h | nicht auswertbar | 0,43315 |
| FR · Ausgleichsenergie Überschuss | Minimum 1h | H11 | Mittel 1h | nicht auswertbar | -0,0059374 |

## Partialkontrolle des Preis/H11-Falls

| Zusatzkontrollen (nach Tagesprofil und Tagesmitteln) | n | Ausgangswert gleiche Stichprobe | partielles r |
|---|---:|---:|---:|
| keine | 669 | -0,0059374 | -0,0059374 |
| DE Last, FR Last, Spannung Mittel 1h | 669 | -0,0059374 | -0,10708 |
| DE Last, FR Last, Spannung Mittel 1h, DE→FR signiert, DE→FR Betrag | 669 | -0,0059374 | -0,1096 |

## Erzeugungsarten gegen H11

| Erzeugungsart, beide Mittel 1 h | n | roh | beide Zeitkontrollen | erste / zweite Hälfte | zusätzlich Preis, Last und Spannung |
|---|---:|---:|---:|---|---:|
| FR · Speicherwasser | 669 | 0,67273 | 0,47724 | 0,011525 / -0,05702 | 0,22615 |
| FR · Kernenergie | 669 | -0,36852 | 0,35921 | 0,37853 / 0,26297 | 0,15669 |
| FR · Pumpspeicher | 669 | 0,60873 | 0,35707 | 0,017138 / -0,083494 | 0,2762 |
| FR · Laufwasser | 669 | 0,274 | 0,35269 | -0,26424 / 0,12582 | 0,00034035 |
| FR · Steinkohle | 269 | 0,67039 | 0,24945 | 0,24945 / nicht auswertbar | 0,33402 |
| FR · PV | 392 | -0,12864 | 0,20549 | 0,15226 / 0,077439 | 0,20547 |
| FR · Onshore-Wind | 669 | -0,29388 | -0,20508 | -0,4052 / -0,08754 | -0,049871 |
| FR · Öl | 669 | 0,28158 | 0,13508 | -0,05494 / 0,051091 | 0,018914 |
| FR · Gas | 669 | 0,51813 | -0,12636 | -0,17167 / 0,3235 | -0,08413 |
| FR · Biomasse | 669 | -0,24738 | -0,12559 | -0,1029 / -0,16154 | 0,040825 |
| FR · Speicher B25 | 669 | 0,30698 | 0,084281 | 0,04963 / -0,06274 | 0,11005 |
| FR · Offshore-Wind | 669 | -0,21492 | 0,078222 | -0,3089 / -0,0029054 | 0,11879 |
| FR · Abfall | 669 | -0,25055 | -0,073774 | 0,5227 / 0,27728 | 0,24678 |

## Weitere Kontrollen, Grenzen und Reproduktion

`ortsvergleich.json`: gemeinsame H5/H7/THD-Kanäle. `zeitversatz.json`: feste fünf Versätze und eindeutige Lagdefinition (positiv = Fluss NACH Harmonik). `primaer_fluss.json`: zusätzlich Richtungstrennung und Tages-Auslassbereiche. `partial.json`: weitere feste Fluss-/Last-/Spannungs-/Preismodelle mit identischen Ausgangsstichproben. `kontrollen.json`: unabhängige gemeinsame OLS auf Tages-/Uhrzeit-Dummies, Mainzer Sieben-Tage-Blöcke und gezielte Erzeugungs-/Preisintervalle. `staerkste_metriken.json`: die größten unterschiedlichen Gesamtabschnittswerte, einschließlich zeitlich instabiler Fälle. `alle_ergebnisse.csv.gz`: sämtliche Quell-/Operatorpaare mit Halbkampagnen- und Vor-DST-Diagnostik.

Ursprüngliche Flussauflösungen und Lücken stehen in `fluss_quellen.json`. Die DE-Grenze ist viertelstündlich; einzelne weitere Grenzen sind stündlich, dort werden nur deklarierte Intervallmittel wiederholt. Kein Überbrücken von Lücken oder Nullergänzen fehlender Meldungen. PV-haltige Quellen auf beiden Ausgaben 06–20 Uhr. Hn sind signierte Leistungsharmonische; primär wird ihr Betrag verglichen. Konstante/spärliche Kanäle nicht korrelierbar; H11 in Mainz konstant. Keine kausale Herkunftsaussage. Bonner Intervalle beruhen auf sieben Kalendertagen; Mehrfachsuche und mehrtägige Abhängigkeit bleiben offen. Mainzer Zeitbezug nach der Umstellung am 25. Oktober ungeklärt; separate Sensitivität bis 24. Oktober ist ausgewiesen.

Reproduktion ab Projektwurzel mit vorhandener `.venv\Scripts\python.exe`: `analysis/nl_fr_harmonische/FR/auswerten.py`, danach `kontrollen.py` in demselben Ordner. Alle Daten sind lokal; nur `../abrufen.py` benötigt den vorhandenen ENTSO-E-Zugang. [Länderüberblick](../BERICHT.md).
