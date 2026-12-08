# H11: Erzeugung oder Preis? Vergleich Belgien, Niederlande und Frankreich

**H11 hängt in der Bonner Woche auch mit Erzeugungsarten zusammen, nicht nur mit Preisen.** Die Erzeugungsbeziehungen sind meist schwächer; nach zusätzlicher Berücksichtigung von Preisen, Last und Spannung werden sie nochmals kleiner. Die physische Flussanalyse für NL und FR wurde mit denselben festen Verfahren wie für BE wiederholt.

## 1. H11 und belgische Erzeugung

H11 ist nur in Bonn variabel. In Mainz ist dieser Exportkanal konstant null und damit nicht korrelierbar. Die Tabelle verwendet einheitlich ein festes Stundenmittel auf beiden Seiten (vier vollständige Viertelstunden). Bei PV sind beide Ausgaben auf 06–20 Uhr begrenzt. Roh-r, Uhrzeitkontrolle und zusätzliche Tagesmittelkontrolle beantworten unterschiedliche Fragen.

| Belgische Erzeugung | n | roh | Tagesprofil entfernt | zusätzlich Tagesmittel entfernt | erste / zweite Hälfte, beide Kontrollen |
|---|---:|---:|---:|---:|---|
| Abfall | 669 | -0,085194 | -0,23714 | -0,32676 | -0,35588 / -0,30788 |
| Öl | 669 | 0,43683 | 0,43216 | 0,29571 | -0,12583 / 0,33353 |
| Pumpspeicher | 218 | 0,21185 | -0,034053 | -0,29178 | -0,47936 / -0,74539 |
| Onshore-Wind | 669 | -0,27266 | -0,48726 | -0,23809 | -0,36342 / -0,21861 |
| Offshore-Wind | 620 | -0,14067 | -0,32631 | -0,21308 | -0,45666 / -0,30954 |
| Kernenergie | 669 | -0,084371 | -0,16741 | 0,14168 | 0,19273 / -0,060226 |
| Speicher B25 | 669 | 0,47339 | 0,11091 | 0,12327 | -0,11788 / 0,192 |
| Gas | 669 | 0,55949 | 0,64724 | 0,12079 | 0,23657 / 0,38075 |
| Biomasse | 669 | 0,30848 | 0,37187 | 0,10467 | -0,2445 / 0,25833 |
| Laufwasser | 669 | 0,24986 | 0,076853 | 0,080141 | -0,13375 / 0,33316 |
| PV | 392 | -0,17037 | -0,12095 | -0,074833 | 0,072508 / -0,22355 |
| Sonstige | 669 | -0,21162 | -0,20056 | -0,058539 | 0,56824 / -0,023919 |

Am überzeugendsten innerhalb dieser kurzen Kampagne ist **Abfallerzeugung**: r = −0,32676, gleiche Richtung in beiden Hälften; 95%-Tages-Blockbootstrap [-0,46866; -0,11877]. Onshore-Wind ist moderat negativ, sein Tagesbootstrap umfasst aber null. Die Ölerzeugung hat zwar einen höheren positiven Gesamtwert, wechselt jedoch zwischen den Hälften das Vorzeichen. Pumpspeicher werden nur auf einem kleinen gemeinsamen Zeitabschnitt ausgewertet; fehlende Meldungen sind keine Nullen. Gas ist ein gutes Beispiel gemeinsamer Tagesniveaus: roh 0,55949, nach beiden Zeitkontrollen nur 0,12079.

## 2. Dieselbe H11-Generation-Prüfung für NL und FR

| Land / Erzeugung | beide Zeitkontrollen | 95%-Tagesbootstrap | zusätzlich Landespreise, DE-/Landeslast und lokale Spannung |
|---|---:|---|---:|
| BE · Abfall | -0,32676 | [-0,46866; -0,11877] | -0,17052 |
| BE · Onshore-Wind | -0,23809 | [-0,56703; 0,12753] | -0,065425 |
| NL · Steinkohle | 0,28838 | [0,017389; 0,51003] | 0,08424 |
| FR · Speicherwasser | 0,47724 | [0,18134; 0,66193] | 0,22615 |
| FR · Kernenergie | 0,35921 | [0,089545; 0,50681] | 0,15669 |

**NL:** Steinkohle ist unter den einheitlichen Stundenmittel-Erzeugungstests der führende H11-Kandidat. **FR:** Speicherwasser liefert den höchsten Gesamtwert, bleibt aber in den zwei getrennten Hälften nicht gleichgerichtet. Kernenergie ist mit 0,35921 kleiner, jedoch in beiden Hälften positiv. Nach den zusätzlichen Preis-/Last-/Spannungskontrollen verbleiben aus allen drei Ländern nur kleinere bedingte Erzeugungsbeziehungen. Das beweist weder einen Preis als Ursache noch die Abwesenheit echter Erzeugungseffekte: Die Kontrollgrößen können gemeinsame reale Prozesse mit entfernen.

## 3. H11 und Preise: identische Operatoren über alle drei Länder

| Preis / Operatoren | BE | NL | FR |
|---|---:|---:|---:|
| Day-Ahead: beide Mittel 1 h | 0,54832 | 0,54464 | 0,43315 |
| Ausgleichsenergie: beide Mittel 1 h | 0,54455 | 0,58451 | 0,032013 |
| Ausgleichsenergie Minimum 1 h ↔ H11 Mittel 1 h | 0,58604 | 0,47339 | -0,0059374 |

Bei NL ist der hohe Ausgleichsenergie-Stundenmittelwert zeitlich instabil (zweite Hälfte dreht das Vorzeichen). FR-Ausgleichsenergie liefert mit dem ursprünglich für BE verwendeten festen Stundenminimum keinen entsprechenden H11-Treffer. Damit ist die Bonner H11-Reihe nicht pauschal mit jedem Preis oder jeder Erzeugung gekoppelt. Ähnliche Landespreisbeziehungen sind keine unabhängigen Bestätigungen eines räumlichen Verursachers.

## 4. Physische DE-Flüsse: Vorzeichen und Absolutbetrag

Die [ENTSO-E-A11-Flüsse](https://transparencyplatform.zendesk.com/hc/en-us/articles/15727773247124-Query-Response) wurden für jede Richtung separat abgefragt. Für NL und FR liefert das Deutschland-Gebiet eigene Publikationen; ein DE/LU-Fallback war nicht nötig. Positive Analysewerte bedeuten DE→NL bzw. DE→FR, negative Werte die Gegenrichtung. 30-/60-Minuten-Intervallmittel anderer Grenzen werden nur innerhalb ihres erklärten Intervalls wiederholt, ohne Lückeninterpolation. Die Hauptgrenzen mit DE sind ursprünglich viertelstündlich.

| DE→Land / Kanal | Flussgröße | Mainz r, beide Zeitkontrollen | Bonn r, beide Zeitkontrollen |
|---|---|---:|---:|
| DE→BE ↔ abs(H5) | signiert | 0,15815 | 0,081586 |
| DE→BE ↔ abs(H5) | Absolutbetrag | 0,0046135 | 0,045383 |
| DE→BE ↔ abs(H7) | signiert | -0,055254 | -0,078427 |
| DE→BE ↔ abs(H7) | Absolutbetrag | -0,045618 | -0,038034 |
| DE→NL ↔ abs(H5) | signiert | 0,22727 | 0,027039 |
| DE→NL ↔ abs(H5) | Absolutbetrag | -0,065397 | -0,010982 |
| DE→NL ↔ abs(H7) | signiert | -0,077746 | 0,11409 |
| DE→NL ↔ abs(H7) | Absolutbetrag | 0,061209 | -0,098126 |
| DE→FR ↔ abs(H5) | signiert | 0,3491 | -0,022639 |
| DE→FR ↔ abs(H5) | Absolutbetrag | -0,065286 | -0,24638 |
| DE→FR ↔ abs(H7) | signiert | -0,051926 | -0,28845 |
| DE→FR ↔ abs(H7) | Absolutbetrag | -0,010828 | 0,22234 |

**H5:** Signierte DE→FR- und DE→NL-Flüsse sind in Mainz auffälliger als in Bonn; für FR bleibt der Mainzer Treffer auch bis einschließlich 24. Oktober bestehen. **H7:** Bei FR ist dagegen die Bonner Messwoche auffälliger. Es gibt keinen einheitlichen „näher am Nachbarland = stärker“-Befund. Bei BE und NL sind die Flussbetragsbeziehungen meist klein. Bei FR sind Flussbetrag und Vorzeichen teilweise gekoppelt, weil die Flussrichtung im Zeitraum häufig dieselbe ist; diese Treffer sind keine unabhängigen Bestätigungen.

### Bedingung auf weitere Grenzflüsse

Zusätzlich wurden die beiden jeweils anderen DE-Grenzen, deren Beträge sowie DE-/Landeslast und örtliche Spannung linear berücksichtigt. Alle Größen sind zuvor um Tagesprofil und individuelle Tagesmittel bereinigt; die Stichproben sind je Vergleich identisch.

| Signierter Grenzfluss ↔ Harmonikbetrag | Mainz vorher / zusätzlich bedingt | Bonn vorher / zusätzlich bedingt |
|---|---|---|
| DE→BE ↔ abs(H5) | 0,15815 / 0,043592 | 0,081586 / -0,04707 |
| DE→BE ↔ abs(H7) | -0,055254 / -0,025512 | -0,078427 / 0,0085859 |
| DE→NL ↔ abs(H5) | 0,22727 / 0,032235 | 0,027039 / 0,0905 |
| DE→NL ↔ abs(H7) | -0,077746 / -0,045544 | 0,11409 / 0,22908 |
| DE→FR ↔ abs(H5) | 0,3491 / 0,24791 | -0,022639 / 0,01827 |
| DE→FR ↔ abs(H7) | -0,051926 / 0,0053595 | -0,28845 / -0,4101 |

Ein Teil der Mainzer NL-/BE-Flussbeziehungen wird von gemeinsamen Last-/Flussmustern getragen. Der FR/H5-Zusammenhang bleibt nach dieser zusätzlichen Bedingung kleiner erhalten. Die zusätzliche Bedingung kann aber reale gemeinsame Flusspfade entfernen und identifiziert keinen kausalen Herkunftseffekt.

## 5. Vollständigkeit und Grenzen

Für NL und FR wurde die BE-Pipeline wiederholt: alle verfügbaren nationalen Erzeugungsarten, Last, Day-Ahead-/Ausgleichsenergiepreise, Bilanzsaldo, feste Summen/Anteile; alle direkten physischen Nachbarflüsse, Gesamt-/Restimport; Wert, Betrag, Differenz, Betrag der Differenz, ein einziges fixes Stundenmittel/-minimum; Harmonikwerte/-beträge/-differenzen/-stundenmittel; Roh-, Uhrzeit- und Tagesmittelkontrolle, getrennte Hälften und Mainzer Sensitivität bis 24. Oktober; 500 Tages-Blockbootstrap-Replikate und Tages-Auslasskontrollen für die direkten DE-Flussfälle; Flussrichtungsgruppen, feste Diagnoseversätze −60/−15/0/+15/+60 Minuten; Last-/Spannungs-/Preis-/Fluss-Partialkontrollen, gleich lange Mainzer Wochenblöcke und unabhängige OLS-Nachrechnung.

Die Daten enthalten signierte Leistungsharmonische L1N, keine nachgewiesenen Spannungs-/Stromharmonischen. H1 und konstante/spärliche Kanäle sind ausgeschlossen. H11 nur Bonn; Mainz Oktober und Bonn November sind nicht gleichzeitig gemessen. Messort und Jahreszeit sind nicht zu trennen. Sieben Tage Bonn, überlappende Fenster, viele verwandte Varianten und Auswahlverzerrung begrenzen die Aussagekraft; Bootstrap korrigiert die Suche und mehrtägige Autokorrelation nicht. Ein zusätzlicher Tagesmittelabzug kann auch reale Tagesniveau-Effekte entfernen; ein kleiner Rest beweist keine vollständige Unabhängigkeit.

## Dateien

- [NL: Einzelbericht](NL/BERICHT.md), [Flussgrafik](NL/fluss_harmonische.png).
- [FR: Einzelbericht](FR/BERICHT.md), [Flussgrafik](FR/fluss_harmonische.png).
- `h11_ergebnisse.json`: alle festen Erzeugungs-/Preisrezepte und Kontrollen; `h11_gepruefte_erzeugung.json`: gezielte Tagesintervalle und unabhängige OLS-Prüfung.
- `quellen/`: normalisierte A11-Richtungsreihen ohne API-Schlüssel, mit sicheren Abfrageparametern und nativer Auflösung.
- `NL/` und `FR/`: vollständige komprimierte Ergebnistabellen, primäre Flussfälle, Richtungskontrollen, Partialmodelle, zeitliche Diagnose und Quellenhashes.
- `grenzfluss_kreuzpruefung.json`: Konsistenz gegen die schon vorhandene Elia-Publikation der jeweiligen gemeinsamen BE-Grenze; kein unabhängiger Zählernachweis für die DE-Grenze.
- `abrufen.py`, `vorbereiten.py`, `h11_erzeugung.py`, `grenzfluss_kontrolle.py`, Länder-`auswerten.py`/`kontrollen.py`, `bericht.py`: reproduzierbare Rechnungen.

Bestehende `.venv\Scripts\python.exe`, NumPy und Matplotlib; `OPENBLAS_NUM_THREADS=1`. Alle neuen normalisierten Flussdaten werden komprimiert mitgeliefert. Der ENTSO-E-Schlüssel wird nur für neue Abrufe benötigt und bleibt ausschließlich im Speicher.
