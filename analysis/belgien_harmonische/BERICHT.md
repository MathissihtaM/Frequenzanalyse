# Belgien, physischer DE–BE-Fluss und Leistungsharmonische

**Der physische DE–BE-Fluss liefert keinen starken bereinigten Zusammenhang mit den gemessenen Harmonischen.** Weder das Vorzeichen noch der Absolutbetrag stützen in diesen beiden Kampagnen eine starke gleichzeitige Fluss–Harmonik-Beziehung. Einige belgische Preis- und Erzeugungsgrößen sind deutlich stärker korreliert. Ihre Beziehung wird nicht durch den direkten DE–BE-Fluss allein erklärt.

**Ein pauschales „Belgien wirkt in Bonn stärker als in Mainz“ ist nicht belegt.** Bestimmte belgische Preise und Erzeugungsgrößen sind in Bonn auffälliger. Beim direkten Fluss bleibt dagegen auch in Bonn nur wenig übrig. Mainz wurde im Oktober, Bonn im November gemessen: Messort und Zeitraum sind nicht voneinander trennbar.

## Daten, Vorzeichen und Abgrenzung

Primärquelle ist [Elia ODS026](https://opendata.elia.be/explore/dataset/ods026/), physische Flüsse nach einzelnen Nachbarländern. Elia zählt Exporte **aus Belgien** positiv. Für diese Analyse wird der Deutschland-Wert negiert: **positiv = DE→BE, negativ = BE→DE**. Der Betrag ist |P_DE→BE|, unabhängig von der Richtung. Luxemburg ist eine eigene Grenzreihe und wird nicht in den Deutschland-Fluss hineingerechnet. Es werden gemessene physische Intervallmittel, keine Handelsschedules, verwendet.

| Kampagne | Zeitraum | 15-Minuten-Werte je Grenze | DE→BE | BE→DE |
|---|---|---:|---:|---:|
| Mainz | 1.–30. Oktober 2026 laut Import | 2880 | 1797 | 1083 |
| Bonn | 9.–15. November 2026 | 672 | 299 | 373 |

Die Deutschland-Grenzreihe wird gegen den Betrag der separat gemessenen ALEGrO-Leitung in [Elia ODS124](https://opendata.elia.be/explore/dataset/ods124/) geprüft: Betragskorrelation Mainz 0,99981, Bonn 1. Die mittleren absoluten Abweichungen betragen 4,4273 MW und 1,6559 MW. Die beiden Publikationen sind eine Konsistenzkontrolle, keine nachgewiesen unabhängige Messkette.

Hn sind **signierte Leistungsharmonische L1N in Prozent**, keine nachgewiesenen Spannungs-/Stromharmonischen. Der primäre Ortsvergleich verwendet |Hn|, damit die gegensätzliche Fluss-/Normierungsrichtung der Messungen das Vorzeichen nicht künstlich dreht. H1 ist je Messort konstant −100/+100 und ausgeschlossen. Konstante bzw. spärliche Kanäle sind nicht als „r = 0“ zu interpretieren. H5 und H7 sind an beiden Orten sinnvoll vergleichbar. H3 variiert nur in Mainz, H11/H13/H17/H19 nur in Bonn. THD W bleibt ein Exportwert mit ungeklärter Einheit.

## 1. Hauptfrage: signierter und absoluter DE–BE-Fluss

Direkte gleichzeitige Viertelstundenwerte, ohne Glättung. „Tagesprofil“ entfernt von BEIDEN Reihen die mittlere lokale Uhrzeitkurve; „zusätzlich Tagesmittel“ entfernt außerdem das individuelle Niveau jedes Tages (gemeinsame additive Zwei-Wege-Bereinigung bei Lücken). Das letzte r beantwortet die Frage nach zusätzlichen Schwankungen innerhalb der Tage. Es kann echte über Tagesniveaus wirkende Zusammenhänge mit entfernen; ein kleiner Rest ist kein Beweis völliger physikalischer Unabhängigkeit.

| Fluss / Kanal | Ort | r roh | Tagesprofil entfernt | zusätzlich Tagesmittel entfernt | 95%-Tages-Blockbootstrap des letzten r |
|---|---|---:|---:|---:|---|
| DE→BE signiert ↔ abs(H5) | Mainz | 0,1007 | 0,10426 | 0,15815 | [0,029575; 0,27663] |
| DE→BE signiert ↔ abs(H5) | Bonn | 0,25249 | 0,1871 | 0,081586 | [-0,19171; 0,30988] |
| abs(DE↔BE) ↔ abs(H5) | Mainz | 0,03347 | 0,015359 | 0,0046135 | [-0,12891; 0,13174] |
| abs(DE↔BE) ↔ abs(H5) | Bonn | 0,27433 | 0,27395 | 0,045383 | [-0,24218; 0,2883] |
| DE→BE signiert ↔ abs(H7) | Mainz | -0,0032076 | -0,0040867 | -0,055254 | [-0,15377; 0,044054] |
| DE→BE signiert ↔ abs(H7) | Bonn | -0,40276 | -0,49345 | -0,078427 | [-0,24231; 0,091414] |
| abs(DE↔BE) ↔ abs(H7) | Mainz | 0,080799 | 0,01114 | -0,045618 | [-0,1462; 0,060162] |
| abs(DE↔BE) ↔ abs(H7) | Bonn | -0,04787 | -0,11185 | -0,038034 | [-0,22545; 0,2158] |
| DE→BE signiert ↔ abs(H11) | Bonn | -0,35001 | -0,40815 | -0,081297 | [-0,39008; 0,17606] |
| abs(DE↔BE) ↔ abs(H11) | Bonn | -0,0003071 | -0,08189 | -0,025434 | [-0,19963; 0,1341] |

Bonn |H7| ist das deutlichste Beispiel einer zunächst auffälligen Flusskorrelation: roh -0,40276, nach Tagesprofilabzug -0,49345, nach zusätzlichem Tagesmittelabzug nur -0,078427. Die stärkere Rohbeziehung wird damit wesentlich von Unterschieden der Tagesniveaus getragen. Die Korrelation der sieben Bonner Tagesmittel beträgt −0,84591; in Mainz über 30 Tage nur 0,10358. Das ist ein auffälliger Zusammenhang zwischen Tagen, aber mit nur sieben Bonner Tageswerten kein belastbarer Beleg einer direkten Flusswirkung. Der Flussbetrag zeigt weder bei H5 noch bei H7 einen starken Zusammenhang.

![Signierter Fluss und H7 vor/nach Zeitkontrollen](fluss_h7_vor_nach.png)

![Physischer Fluss und Harmonikbeträge, beide Zeitkontrollen entfernt](fluss_harmonische.png)

![Gleiche Kanäle an beiden Messorten](fluss_h5_h7.png)

Auch feste Stundenmittel, einfache Differenzen, Beträge der Flussänderung und genau ein festes Stundenminimum wurden geprüft. Der größte bereinigte Betrag irgendeines Harmonik–DE-Fluss-Treffers in diesem festen Operatorraster ist kleiner als 0,18. Für die direkten Flüsse wurden zusätzlich −60/−15/0/+15/+60 Minuten geprüft: auch dort |r| < 0,17. Positiver Diagnoseversatz bedeutet Fluss NACH Harmonik und darf nicht als Ursache der vorhergehenden Harmonik gelesen werden. Die nach Flussrichtung getrennten Korrelationen und sämtliche Einzelkanäle stehen in `primaer_fluss.json`.

## 2. Können Last, Spannung oder belgische Preise den Flussbefund erklären?

Nach den Zeitkontrollen werden BE-Last, DE-Last und örtliche Spannung als feste lineare Kontrollgrößen berücksichtigt. Baseline und partielles r werden in `partial.json` jeweils auf identischen Beobachtungen ausgewiesen.

| Fall | Ausgangswert gleicher Stichprobe | zusätzlich DE-/BE-Last und Spannung | zusätzlich BE-Ausgleichsenergiepreis |
|---|---:|---:|---:|
| Mainz · DE→BE ↔ H5 (Betrag) | 0,15823 | 0,14248 | 0,13618 |
| Bonn · DE→BE ↔ H5 (Betrag) | 0,080586 | -0,0059736 | -0,015964 |
| Bonn · DE→BE ↔ H11 (Mittel 1h) | -0,1086 | -0,15642 | -0,097976 |

**Umgekehrte Kontrolle des bekannten BE-Preis/H11-Treffers:** Das r beträgt nach Zeitkontrollen 0,58604, nach Last-/Spannungskontrolle 0,42204 und nach zusätzlicher Berücksichtigung von DE–BE-Fluss UND Flussbetrag 0,41337. Der Preis/H11-Zusammenhang ist damit nicht bloß eine lineare Wiederholung dieses direkten Grenzflusses. Weitere gemeinsame Betriebszustände und örtliche Verbraucher bleiben mögliche Erklärungen; weder Preis noch Fluss sind dadurch als Verursacher identifiziert.

## 3. Andere belgische Metriken und direkter Ortsvergleich

Geprüft wurden belgische Last, gemeldete Erzeugungsarten (u. a. Gas, Kernenergie, PV, Wind, Pump-/Speicherwasser), Day-Ahead- und Ausgleichsenergiepreise, Bilanzsaldo, feste Erzeugungssummen/-anteile sowie die physischen Flüsse an allen fünf BE-Grenzen. Alle Preise sind EUR/MWh; fehlende Werte werden nicht als null ergänzt. BE-Erzeugung liegt zum Teil ursprünglich stündlich vor: auf Viertelstunden wiederholte Intervallwerte liefern keine zusätzlichen unabhängigen Messungen.

| Belgischer Parameter / feste Operatoren | Harmonik | Mainz r bereinigt | Bonn r bereinigt |
|---|---|---:|---:|
| Gas · Wert | H5 · Betrag | -0,23414 | -0,40657 |
| Gemeldeter Gas/Kohle/Biomasse-Anteil · Mittel 1 h | H5 · Betrag | -0,23983 | -0,48436 |
| Last · Wert | H5 · Betrag | 0,14554 | 0,099028 |
| Last · Wert | H7 · Betrag | 0,15571 | -0,029975 |
| PV/Last · Wert · beide Seiten 06–20 Uhr | H7 · Betrag | -0,14853 | -0,28214 |
| Day-Ahead-Preis · Mittel 1 h | H11 · Mittel 1h | konstant / nicht auswertbar | 0,54832 |
| Ausgleichsenergiepreis · Minimum 1 h | H11 · Mittel 1h | konstant / nicht auswertbar | 0,58604 |

**Lesart:** Gas-/thermische Erzeugungsgrößen haben im Bonner Gesamtabschnitt höhere |r| mit |H5|. Die Bonner Halbkampagnen sind dabei stark unterschiedlich und können das Vorzeichen wechseln; diese hohe Gesamtzahl ist keine stabile räumliche Kopplung. Der Tages-Blockbootstrap umfasst in Bonn sowohl beim Gas/|H5|- als auch beim Erzeugungsanteil/|H5|-Treffer null; die entsprechenden Mainzer Beziehungen sind kleiner, aber über die verfügbaren Tage beständiger. Bei BE-Last/|H7| ist Bonn nach Zeitkontrollen sogar deutlich schwächer als Mainz. Der zuvor hohe Bonner Rohwert von ungefähr 0,63 verschwindet nach Abzug der Uhrzeitstruktur. BE-Preis/H11 lässt sich nicht mit Mainz vergleichen, weil H11 dort konstant ist. Ein Ortsvergleich nach dem jeweils größten Treffer wäre zusätzlich durch unterschiedliche verfügbare Kanäle verzerrt.

Die beiden belgischen Ausgleichsenergie-Preisrichtungen A04/A05 sind in diesen Daten identisch und keine unabhängigen Bestätigungen. Die Erzeugungsanteile sind Meldegrößen/Proxys, keine direkte Messung physischer Trägheit oder Umrichteranteile. Roh-r, Tagesprofil-r, beide Zeitkontrollen, erste/zweite Hälfte und die Oktoberkontrolle bis 24. Oktober stehen für sämtliche 9984 Kombinationen in `alle_ergebnisse.csv.gz`.

## 4. Robustheit und Grenzen

500 Tages-Blockbootstrap-Wiederholungen für direkte Flussfälle und ausgewählte belgische Metriken, beide Zeitkontrollen pro Wiederholung neu angepasst. Bonn umfasst nur sieben Tage; breite Intervalle sind zu erwarten. Die Intervalle korrigieren nicht für die Auswahl nach einer breiten Suche oder mehrtägige Autokorrelation. Mainz wurde außerdem in vier getrennte Sieben-Kalendertage-Blöcke zerlegt (`kontrollen.json`), damit die längere Messdauer nicht als stärkere Evidenz eines Ortsunterschieds missverstanden wird. Direkte Flusskorrelationen sind unabhängig mit gemeinsamer OLS-Regression auf Uhrzeit- und Tages-Dummies rekonstruiert.

Der Mainzer Gerätezeitbezug wurde mit festem UTC+02 importiert; nach der Zeitumstellung am 25. Oktober ist die Zuordnung zur tatsächlichen Ortszeit ungeklärt. Die Sensitivitätswerte bis einschließlich 24. Oktober stehen im Ergebnisdatensatz. Die Analyse misst statistische Beziehungen lokaler Leistungsharmonischer, keine aus Belgien einlaufenden Spannungsoberwellen und keine kausale Fernwirkung.

## Dateien und Reproduktion

- `abrufen.py`: öffentliche Elia-Daten herunterladen; `abruf_provenienz.json` dokumentiert URLs, Richtung und Dateihashes.
- `auswerten.py`: vollständige Berechnung. `--reuse-bootstrap` übernimmt bereits berechnete Intervalle nur bei identischen Eingangshashes und identischen Punktwerten.
- `kontrollen.py`: unabhängige OLS-Prüfung, gezielte Intervalle und Mainzer Sieben-Tage-Blöcke.
- `bericht.py`: Bericht und Grafik aus gespeicherten Ergebnissen.
- `primaer_fluss.json`, `ortsvergleich.json`, `partial.json`, `zeitversatz.json`, `staerkste_metriken.json`: Detailwerte.
- `provenienz.json`: Quellenhashes und exakte Methodik; `kanalqualitaet.json`: ausgeschlossene/konstante Kanäle.

Ab Projektwurzel mit vorhandener `.venv\Scripts\python.exe`, NumPy und Matplotlib; `OPENBLAS_NUM_THREADS=1` empfohlen. Alle neu verwendeten Flussdaten werden komprimiert mitgeliefert. Die normierten belgischen Marktdaten liegen bereits versioniert unter `analysis/breite_suche/harmonische/marktdaten.json.gz`.
