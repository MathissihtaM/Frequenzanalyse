# NL: Marktdaten und physische Flüsse gegen lokale Harmonische

8856 Quell-/Operator-/Kampagnenberechnungen; dieselben festen Methoden wie in der BE-Untersuchung. Alle Zahlen sind explorativ. Messort (Mainz/Bonn) und Messmonat (Oktober/November) sind nicht getrennt identifizierbar.

## Primäre DE-Grenze: rohe und bereinigte Zusammenhänge

Positiv = DE→NL. Harmonikbetrag abs(Hn). Beide Reihen erhalten identische Zeitkontrollen; direkte gleichzeitige Werte ohne Glättung.

| Kanal | Flussgröße | Ort | n | roh | Tagesprofil entfernt | zusätzlich Tagesmittel entfernt | Tagesbootstrap 95 % |
|---|---|---|---:|---:|---:|---:|---|
| H3 | Wert | Mainz | 2880 | -0,094395 | -0,19963 | -0,18259 | [-0,29524; -0,080077] |
| H3 | Betrag | Mainz | 2880 | 0,099322 | 0,05875 | 0,047242 | [-0,063494; 0,17251] |
| H5 | Wert | Mainz | 2880 | 0,11718 | 0,11597 | 0,22727 | [0,10367; 0,34612] |
| H5 | Betrag | Mainz | 2880 | -0,074181 | -0,079137 | -0,065397 | [-0,18353; 0,058936] |
| H7 | Wert | Mainz | 2880 | -0,044964 | -0,050594 | -0,077746 | [-0,19374; 0,040378] |
| H7 | Betrag | Mainz | 2880 | 0,045989 | 0,09814 | 0,061209 | [-0,029778; 0,15955] |
| THD | Wert | Mainz | 2880 | 0,011443 | 0,011774 | 0,057937 | [-0,058358; 0,17914] |
| THD | Betrag | Mainz | 2880 | -0,0055819 | -0,012728 | 0,0049422 | [-0,099135; 0,10622] |
| H5 | Wert | Bonn | 672 | 0,5578 | 0,58263 | 0,027039 | [-0,12337; 0,42267] |
| H5 | Betrag | Bonn | 672 | 0,062964 | 0,1069 | -0,010982 | [-0,29773; 0,25604] |
| H7 | Wert | Bonn | 672 | -0,36661 | -0,62439 | 0,11409 | [-0,25833; 0,46954] |
| H7 | Betrag | Bonn | 672 | -0,20094 | -0,049861 | -0,098126 | [-0,35352; 0,21984] |
| H11 | Wert | Bonn | 672 | -0,3601 | -0,4914 | 0,24129 | [-0,22831; 0,52625] |
| H11 | Betrag | Bonn | 672 | -0,29672 | -0,18338 | -0,13463 | [-0,44613; 0,22469] |
| H13 | Wert | Bonn | 672 | -0,40714 | -0,54312 | 0,14472 | [-0,18472; 0,44536] |
| H13 | Betrag | Bonn | 672 | -0,42127 | -0,25583 | -0,2591 | [-0,57549; 0,10377] |
| H17 | Wert | Bonn | 672 | 0,35789 | 0,40199 | -0,008838 | [-0,21316; 0,15064] |
| H17 | Betrag | Bonn | 672 | 0,046882 | 0,050151 | -0,041039 | [-0,27236; 0,1347] |
| H19 | Wert | Bonn | 672 | 0,29458 | 0,36002 | -0,047941 | [-0,3171; 0,16834] |
| H19 | Betrag | Bonn | 672 | 0,0085248 | 0,03583 | -0,11557 | [-0,34891; 0,075337] |
| THD | Wert | Bonn | 672 | -0,12422 | -0,17583 | 0,24828 | [-0,17179; 0,50858] |
| THD | Betrag | Bonn | 672 | -0,26372 | -0,020769 | -0,17115 | [-0,40495; 0,13394] |

![Physische DE-Grenzflüsse und Harmonikbeträge](fluss_harmonische.png)

## Andere Landesmetriken: dieselben vergleichbaren Kanäle

| Landesmetrik | Marktoperator | Harmonik | Netzoperator | Mainz | Bonn |
|---|---|---|---|---:|---:|
| NL · Last | Wert | H5 | Betrag | 0,016881 | -0,2094 |
| NL · Last | Wert | H7 | Betrag | 0,13913 | 0,21834 |
| NL · Gas | Wert | H5 | Betrag | -0,29327 | -0,522 |
| NL · Wind | Wert | H7 | Betrag | -0,0048603 | -0,16829 |
| NL · PV/Last | Wert | H7 | Betrag | -0,10405 | -0,34313 |
| NL · Gas+Kohle+Biomasse/Last | Mittel 1h | H5 | Betrag | -0,20228 | -0,34377 |
| NL · Day-Ahead-Preis | Mittel 1h | H11 | Mittel 1h | nicht auswertbar | 0,54464 |
| NL · Ausgleichsenergie Überschuss | Minimum 1h | H11 | Mittel 1h | nicht auswertbar | 0,47339 |

## Partialkontrolle des Preis/H11-Falls

| Zusatzkontrollen (nach Tagesprofil und Tagesmitteln) | n | Ausgangswert gleiche Stichprobe | partielles r |
|---|---:|---:|---:|
| keine | 669 | 0,47339 | 0,47339 |
| DE Last, NL Last, Spannung Mittel 1h | 669 | 0,47339 | 0,40753 |
| DE Last, NL Last, Spannung Mittel 1h, DE→NL signiert, DE→NL Betrag | 669 | 0,47339 | 0,35029 |

## Erzeugungsarten gegen H11

| Erzeugungsart, beide Mittel 1 h | n | roh | beide Zeitkontrollen | erste / zweite Hälfte | zusätzlich Preis, Last und Spannung |
|---|---:|---:|---:|---|---:|
| NL · Steinkohle | 669 | 0,031893 | 0,28838 | 0,49919 / 0,12427 | 0,08424 |
| NL · Offshore-Wind | 669 | -0,22299 | -0,20405 | -0,42104 / -0,193 | -0,093873 |
| NL · Abfall | 669 | -0,11814 | -0,15448 | -0,059221 / -0,091549 | -0,022604 |
| NL · Sonstige | 669 | -0,037911 | -0,13709 | -0,1275 / -0,19043 | -0,091173 |
| NL · Gas | 669 | 0,39573 | -0,13121 | 0,00080345 / 0,38624 | -0,08495 |
| NL · Onshore-Wind | 669 | -0,29722 | -0,12551 | -0,27142 / 0,0065325 | -0,010187 |
| NL · PV | 392 | -0,16357 | 0,084135 | 0,081284 / -0,37104 | 0,18412 |
| NL · Kernenergie | 669 | -0,11193 | -0,076846 | -0,015784 / 0,03281 | 0,01793 |
| NL · Biomasse | 669 | 0,45087 | 0,033869 | -0,083443 / 0,26149 | -0,0063211 |

## Weitere Kontrollen, Grenzen und Reproduktion

`ortsvergleich.json`: gemeinsame H5/H7/THD-Kanäle. `zeitversatz.json`: feste fünf Versätze und eindeutige Lagdefinition (positiv = Fluss NACH Harmonik). `primaer_fluss.json`: zusätzlich Richtungstrennung und Tages-Auslassbereiche. `partial.json`: weitere feste Fluss-/Last-/Spannungs-/Preismodelle mit identischen Ausgangsstichproben. `kontrollen.json`: unabhängige gemeinsame OLS auf Tages-/Uhrzeit-Dummies, Mainzer Sieben-Tage-Blöcke und gezielte Erzeugungs-/Preisintervalle. `staerkste_metriken.json`: die größten unterschiedlichen Gesamtabschnittswerte, einschließlich zeitlich instabiler Fälle. `alle_ergebnisse.csv.gz`: sämtliche Quell-/Operatorpaare mit Halbkampagnen- und Vor-DST-Diagnostik.

Ursprüngliche Flussauflösungen und Lücken stehen in `fluss_quellen.json`. Die DE-Grenze ist viertelstündlich; einzelne weitere Grenzen sind stündlich, dort werden nur deklarierte Intervallmittel wiederholt. Kein Überbrücken von Lücken oder Nullergänzen fehlender Meldungen. PV-haltige Quellen auf beiden Ausgaben 06–20 Uhr. Hn sind signierte Leistungsharmonische; primär wird ihr Betrag verglichen. Konstante/spärliche Kanäle nicht korrelierbar; H11 in Mainz konstant. Keine kausale Herkunftsaussage. Bonner Intervalle beruhen auf sieben Kalendertagen; Mehrfachsuche und mehrtägige Abhängigkeit bleiben offen. Mainzer Zeitbezug nach der Umstellung am 25. Oktober ungeklärt; separate Sensitivität bis 24. Oktober ist ausgewiesen.

Reproduktion ab Projektwurzel mit vorhandener `.venv\Scripts\python.exe`: `analysis/nl_fr_harmonische/NL/auswerten.py`, danach `kontrollen.py` in demselben Ordner. Alle Daten sind lokal; nur `../abrufen.py` benötigt den vorhandenen ENTSO-E-Zugang. [Länderüberblick](../BERICHT.md).
