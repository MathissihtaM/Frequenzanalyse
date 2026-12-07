# Breite Suche: Netz- und Marktdaten

**Drei neue Kandidaten sind besonders interessant:** niederländischer Bilanzsaldo gegen Frequenzniveau, europäische Residuallaständerungen gegen rampenbereinigte Frequenzunruhe in den Herbstzeiträumen, und belgischer Ausgleichsenergiepreis gegen die lokale H11 in Bonn. Ihre zeitliche und räumliche Übertragbarkeit unterscheidet sich deutlich.

## Suchumfang

Die Suche wurde mit mehreren Subagents und einem zusätzlichen Länderscreening parallel ausgeführt. Alle Daten stammen aus vorhandenen lokalen Messdaten und ENTSO-E-Caches; keine neuen API-Abfragen. Es wurden ausschließlich Netz–Markt- bzw. Netz–Netz-Paare untersucht. Keine Markt–Markt-Korrelationen.

| Zweig | Berechnungen |
|---|---:|
| Frequenz gegen DE/CE | 169.620 |
| Frequenz gegen einzelne europäische Meldegebiete | 45.244 |
| Harmonische/THD/Spannung gegen DE/NL/BE/FR | 63.280 |
| Netzdaten untereinander | 1.730 |
| **Gesamt** | **279.874** |

Diese Zahlen umfassen verwandte Operatorvarianten, Monate und teilweise fünf vorab festgelegte Zeitversätze; es sind keine unabhängigen Hypothesen oder Bestätigungen. Harmonische wurden nur gegen die Marktgebiete **DE, NL, BE und FR** geprüft. Die Harmonischen selbst stammen aus Mainz und Bonn, nicht aus vier nationalen Messnetzen. Die zusätzliche Frequenzsuche umfasst die einzelnen europäischen Meldegebiete; Türkei, Ukraine und Nordafrika bleiben ausgeschlossen.

Frequenz: Juli/Oktober 2025 und Juli/Oktober 2026, dazu Bonn 9.–15. November als kurze Zusatzkontrolle. Harmonische: Mainz Oktober und Bonn November getrennt; die beiden kurzen Reihen sind keine zusätzlichen unabhängigen Replikationsmonate. Feste Stundenfenster statt systematischer numerischer Fensteroptimierung. Keine Viertelstunden-/Stunden-Steigungsoperatoren. Marktdifferenzen vergleichen benachbarte Intervallwerte. PV-haltige Paare werden auf BEIDEN Seiten auf 06:00–20:00 Europe/Berlin beschränkt. Keine Interpolation fehlender Werte.

## 1. Niederländischer Bilanzsaldo und Frequenz

Das ist der beständigste neu gefundene nationale Frequenzkandidat. Bilanzsaldo: ENTSO-E A86/A19, Defizit positiv. Gleichzeitige Intervallwerte, keine Optimierung eines Zeitversatzes. Frequenz aus allen 15 vorhandenen Minutenmitteln je Viertelstunde.

| Kontrolle | Jul 25 | Okt 25 | Jul 26 | Okt 26 | Bonn Nov |
|---|---:|---:|---:|---:|---:|
| Mittleres Tagesprofil beider Reihen entfernt | -0,34393 | -0,32819 | -0,42441 | -0,29705 | -0,28155 |
| zusätzlich individuelle lineare Stundenrampe der Frequenz entfernt | -0,32803 | -0,25971 | -0,30126 | -0,26154 | -0,22617 |
| Tagesprofil und individuelle Tagesmittel beider Reihen entfernt | -0,36827 | -0,38333 | -0,43999 | -0,35852 | -0,30007 |
| Tagesprofil, individuelle Tagesmittel und lineare Stundenrampe entfernt | -0,32889 | -0,26724 | -0,30901 | -0,26692 | -0,2313 |

Die Vorzeichen bleiben in beiden Hälften aller Monate erhalten. Nach zusätzlichem Tagesmittelabzug ebenfalls gleichgerichtet. Die unabhängige Rekonstruktion stimmt mit dem Screening überein; 2.000 Tages-Blockbootstrap-Wiederholungen sind in [kontrolle_nl.json](laenderfrequenz/kontrolle_nl.json) dokumentiert. Auch dieser Zusammenhang ist moderat; Bilanz-/Regelgrößen reagieren selbst auf den Netzzustand. Kein Nachweis einer einseitigen Ursache.

![Niederländischer Bilanzsaldo gegen Frequenz nach Stundenrampen- und Tagesprofilkontrolle](laenderfrequenz/nl_bilanzsaldo.png)

## 2. Europäische Residuallaständerung und Frequenzunruhe

Marktgröße: Betrag der Änderung der gemeldeten CE-Residuallast zwischen benachbarten Viertelstunden. Netzgröße: RMS der Frequenz-Minutenmittel nach Entfernung der individuell angepassten Geraden in JEDER Viertelstunde, anschließend ein festes gleitendes Stundenmittel (vier vollständige Viertelstunden). Mittleres Tagesprofil beider Reihen entfernt, beide Zeitachsen 06–20 Uhr, Zeitversatz null.

| Jul 25 | Okt 25 | Jul 26 | Okt 26 | Bonn Nov |
|---:|---:|---:|---:|---:|
| 0,26698 | 0,35827 | -0,0044118 | 0,43979 | 0,45487 |

Der Zusammenhang ist in beiden Oktobermonaten und der Bonner Woche deutlich; im Juli 2026 fehlt er. Oktober 2026: nach zusätzlichem Tagesmittelabzug 0,41576, Monatshälften 0,36328 / 0,4202, Tages-Blockbootstrap 95 % [0,37589; 0,49931]. Das übersteht die lineare Viertelstundenrampenkontrolle; es ist aber kein ganzjährig replizierter Zusammenhang. Nichtlineare oder wechselnde Fahrplanwirkungen können verbleiben. Die europäischen Quellen sind Meldesummen mit festem, je Quelle teilweise unterschiedlichem Gebietsumfang.

![Residuallast und Frequenzunruhe vor/nach linearer Rampenkontrolle](frequenz/residuallast_kontrolle.png)

## 3. Harmonische gegen Marktdaten

**Die Hn-Reihen sind signierte Leistungsharmonische L1N in Prozent**, keine nachgewiesenen Spannungs-/Stromharmonischen. THD heißt im Export THD W L1N und behält die ungeklärte Einheit Exportwert. H1 ist je Messort konstant (Mainz −100, Bonn +100) und ausgeschlossen. Viele Kanäle sind konstant null; H3 variiert nur in Mainz, H11/H13/H17/H19 nur in Bonn. Eine standortübergreifende Vermischung würde Scheinkorrelationen erzeugen.

Die Werte unten entfernen sowohl das mittlere lokale Tagesprofil als auch individuelle Tagesmittel von BEIDEN Reihen.

| Paar und feste Operatoren | Mainz | Bonn | Einordnung |
|---|---:|---:|---|
| BE-Ausgleichsenergiepreis: Minimum 1 h ↔ H11: Mittel 1 h | nicht auswertbar | 0,58604 | H11 in Mainz konstant; starker lokaler Kandidat |
| DE-Last: Wert ↔ H7: Betrag | 0,17786 | 0,44795 | deutlich stärker in Bonn |
| DE-PV: Maximum 1 h ↔ H3: Wert | 0,34742 | nicht auswertbar | H3 in Bonn konstant; nur 06–20 Uhr |

BE-Preis/H11: roh 0,72171, nach Zeitkontrollen 0,58604; 95%-Tages-Blockbootstrap [0,30042; 0,72668]. Beide Halbkampagnen bleiben positiv; beim Auslassen jeweils eines Tages bleibt der Befund erhalten. Ohne Minimumoperator, bei direkten Werten, verbleibt r = 0,4377; bei Stundenmitteln beider Reihen 0,54455. Die Differenzen beider Größen korrelieren dagegen kaum: r = -0,0075553. Nach zusätzlicher linearer Berücksichtigung der aktuellen deutschen Last, ihres festen Stundenmittels und des örtlichen Spannungs-Stundenmittels bleibt bei identischen 669 Beobachtungen ein partielles r = 0,4367 übrig. Diese Größen erklären einen Teil der Korrelation; örtliche Geräte und weitere gemeinsame Einflüsse bleiben offen. Die Preisrichtungen A04/A05 sind in diesen BE-Daten identisch und keine zwei unabhängigen Bestätigungen. Sieben Tage Bonn und ein dort erst variierender Kanal erlauben keine allgemeine Netzaussage.

DE-Last/H7: Bonn roh 0,81309, nach den beiden Zeitkontrollen 0,44795; Mainz nach denselben Kontrollen nur 0,17786. NL-Gas gegen geglättete L2-Norm der Leistungsharmonischen bleibt lediglich moderat (−0,22932 / −0,27066); das Bonner Bootstrapintervall umfasst null. Diese L2-Norm ist ein Analyseproxy, keine normgerechte THD. Kein Harmonik–Markt-Paar erreicht bereinigt in beiden Messkampagnen |r| ≥ 0,3.

![Belgischer Ausgleichsenergiepreis gegen H11, Bonn](harmonische/be_preis_h11.png)

## 4. Netzdaten untereinander

| Paar | Mainz | Bonn |
|---|---:|---:|
| THD W ↔ |H5| | 0,64403 | 0,3094 |
| THD W ↔ |H7| | 0,30119 | 0,50725 |

Auch hier sind Tagesprofile und individuelle Tagesmittel entfernt. THD und einzelne Harmonische sind eng verwandte Verzerrungsgrößen (mögliche Teil-Ganzes-Beziehungen), keine unabhängige Entdeckung. Nur Bonn: THD/H11 als Stundenmittel erreicht 0,85227; H17/H19 als Stundenmittel 0,48889. Frequenz gegen Harmonische liefert keinen starken über beide Messorte replizierten Kandidaten.

## Was diese Suche nicht belegt

Hohe Einzelkorrelationen sind keine Kausalbelege. Der hohe Bonner Wind/PV-Frequenztreffer von 0,62093 fällt nach Tagesmittelabzug auf 0,12949. Die Marktgrößen sind grenzüberschreitend gekoppelt; ein Treffer mit BE oder NL identifiziert keinen lokalen Verursacher. Bootstrapintervalle resampeln ganze Tage und berücksichtigen die Abhängigkeit innerhalb des Tages, aber keine Auswahlverzerrung durch die breite Suche und keine längerfristige Autokorrelation. Geglättete Daten und stündliche Originalmeldungen erzeugen keine zusätzlichen unabhängigen Beobachtungen. Frequenz-Minutenmittel enthalten keine Schwankungen unterhalb einer Minute.

Die Oktober-2026-Gerätezeit wurde mit festem UTC+02 importiert; der tatsächliche Zeitbezug nach der Zeitumstellung ist ungeklärt. Ausgewählte Kandidaten sind deshalb zusätzlich bis einschließlich 24. Oktober geprüft.

## Reproduktion und Dateien

- [Frequenz: Hauptbefunde](frequenz/HAUPTBEFUNDE.md), [Suche](frequenz/suche.py), [Kontrollen](frequenz/kontrollen.py).
- [Einzelne CE-Meldegebiete](laenderfrequenz/BERICHT.md), [NL-Kontrolle](laenderfrequenz/kontrolle_nl.py).
- [Harmonische: Suche](harmonische/BERICHT.md), [Detailkontrollen](harmonische/KONTROLLEN.md), [Suche](harmonische/suche.py), [Detailrechnung](harmonische/details.py).
- [Netz–Netz](netz/BERICHT.md), [unabhängige OLS-Prüfung](netz/pruefen.py).

Python: vorhandene `.venv\Scripts\python.exe`, NumPy und Matplotlib; keine Zusatzinstallation erfolgt. Für Laptopläufe empfiehlt sich `OPENBLAS_NUM_THREADS=1`. Alle vollständigen Ergebnistabellen/Ranglisten, Suchdefinitionen und Quellenhashes liegen in den Unterordnern. Der Harmonikzweig enthält einen normierten komprimierten Marktsnapshot und kann ohne Rohcache wiederholt werden. Das vollständige zusätzliche Länderscreening benötigt den bestehenden Offlinecache; die Eingänge der angezeigten Kandidaten werden mitgeliefert.

## Zusatz: früher gefundene stark geglättete Formeln

Bereits früher gewählte 12-/24-Stunden-Formeln wurden von einem weiteren Subagent gesondert nachgeprüft, ohne eine neue Fensteroptimierung. Diese Nachrechnung ist nicht in den obigen Screeningzahlen enthalten. Bei PV und Residuallast werden unten beide Seiten auf 06–20 Uhr begrenzt.

| Festes altes Rezept | Kampagne | roh | Tagesprofil und Tagesmittel entfernt | letztes Drittel nach 24 h Abstand, bereinigt | n im letzten Teil |
|---|---|---:|---:|---:|---:|
| H7 und DE-Last: beide Mittel 12 h → Differenz | Bonn | 0,91617 | 0,58734 | -0,039299 | 128 |
| H5 und DE-Residuallast: beide Mittel 24 h | Bonn | -0,8083 | -0,13762 | -0,9937 | 72 |
| H3 Minimum 12 h ↔ DE-PV Maximum 1 h | Mainz | 0,71371 | 0,39865 | 0,36304 | 504 |

Die alte Bonner H7/Last-Korrelation von etwa 0,92 bleibt über die ganze Woche nach Zeitkontrollen noch hoch, trägt aber im kurzen, zeitlich abgetrennten und bereinigten Reststück nicht. In Mainz hat dasselbe Rezept nach Bereinigung sogar ein anderes Vorzeichen. Nur sieben Tage Bonn und 12-/24-Stunden-Überlappungen erlauben keine verlässliche Zahl unabhängiger Beobachtungen. Die alten rückblickend ausgewählten Teilstücke sind keine unabhängige prospektive Validierung. Insbesondere betrifft das sehr hohe r ≈ −0,99370 im Bonner Tageszeit-Test der 24-h-Residuallastformel nur 16 überlappende Uhrzeitpositionen zweier Teil-Tage (15 Residualfreiheitsgrade nach Zeitkontrolle), nicht 72 unabhängige Messungen. Die alten inklusiven Fenster umfassen 49 bzw. 97 Viertelstundenwerte; die neuen festen Stundenfenster oben umfassen vier vollständige Viertelstunden. [Vollständiger gezielter Audit](fruehere_formeln/BERICHT.md).
