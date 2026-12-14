# Geprüfte Beispiele und breite Suche

Die GUI enthält 15 neue Beispiel-Auswertungen. Sie liegen unter **Geprüfte Beispiele/**, getrennt von persönlichen Auswertungen. Bestehende persönliche Auswertungen werden nicht verändert. Die bisher nicht nutzbaren Prognose-/Preisvorlagen mit fehlenden Quellen wurden entfernt.

## Bedienung

Ein Beispiel starten und die Messzeiträume einzeln vergleichen. X und Y starten mit entferntem Tagesprofil; beim Bonner Preis/H11-Beispiel mit zusätzlichen Last-/Spannungskontrollen. Die X-/Y-Auswahl bietet auch Rohwerte und die zusätzliche Tagesmittelkontrolle. Diese Varianten sind berechnete Quellen, keine versteckten gleitenden Operatoren. Die ursprünglichen Mess- und Marktreihen bleiben unverändert.

## Verfahren

- Feste, nicht überlappende UTC-Stunden. Native Intervallmittel werden nach tatsächlicher Dauer gewichtet; mindestens 57 von 60 Minuten müssen abgedeckt sein. Frequenz aus Minutenmitteln, kein bloßes Abgreifen des Minutenwertes am Stundenanfang.
- Änderungen vergleichen ausschließlich benachbarte vollständig verfügbare Stunden. Fehlende Bestandteile einer Summe/Differenz werden nicht als null behandelt.
- Alle Varianten eines Beispiels verwenden je Messzeitraum exakt dieselben gültigen X-/Y-Paare. Tagesprofilabzug je lokaler Stunde und Messzeitraum; zusätzlich iterative Entfernung individueller Tagesmittel bei Lücken.
- Frequenzunruhe ist RMS nach Entfernung der individuell linearen Stundengeraden. Keine Frequenzsteigung als Beispielgröße und keine Aussage über Schwankungen unterhalb einer Minute.
- PV-haltige Vergleiche auf beiden Seiten 06–20 Uhr Europe/Berlin. Mainz nur bis 24. Oktober 2026 einschließlich, vor ungeklärter Loggerzeit nach der Zeitumstellung. Bonn ist eine zusätzliche einwöchige Kampagne, kein voller Vergleichsmonat.
- 1.000 lokale Tages-Blockbootstrap-Wiederholungen, Tagesprofile jeweils neu geschätzt. Keine Korrektur für nachträgliche Auswahl aus vielen verwandten Varianten; keine unabhängigen p-Werte, keine Kausal- oder Prognosevalidierung.
- Die Bootstrapintervalle beziehen sich auf die Tagesprofilstufe, nicht auf die zusätzliche partielle Last-/Spannungs-/Preiskontrolle. Allgemeine Halbzeitfelder entfernen das Tagesprofil je Hälfte neu; die besonderen Kontroll-Halbzeitfelder rechnen zusätzlich Tagesmittel und Kovariaten je Hälfte neu heraus.
- Diese festen Stundenvergleiche sind ein neuer, konservativer Auflösungscheck. Zahlen müssen nicht mit früheren Viertelstunden-/gleitenden Analysen übereinstimmen. Unterschiedliche Quellenformen sind keine statistisch unabhängigen Belege.

## Umfang der breiten Suche

712 numerische Quellen mit geeigneter Auflösung; 477 unterschiedliche variable Quellenformen nach Entfernen affiner Duplikate. 3412 auswertbare Quell-/Operator-/Zielkombinationen und 10217 Zeitraumvergleiche. Zwei feste Marktoperatoren (Wert, Stundenänderung), zwei feste Frequenzgrößen (Niveau, Unruhe) sowie H7-Betrag und H11 als lokale Harmonik-Ziele. Kein Zeitversatz und keine Fensteroptimierung.

## Zusätzliche auffällige Beispiele

- **Ungewollter Austausch:** Der qualitätsgesicherte deutsche Negativrichtungswert bleibt nach Tagesprofil- und Tagesmittelkontrollen in allen vier längeren Zeiträumen negativ mit dem Frequenzniveau verbunden. Auch die beiden Zeitraumhälften sind gleichgerichtet. Nachträglich ausgewählter Kandidat; Definition und Rückkopplung verbieten eine einseitige Ursachenbehauptung.
- **CE-Ausgleichsenergiepreisindex:** Stundenänderungen bei Überschuss liefern eine moderate, über mehrere Zeiträume gleichgerichtete Beziehung. Das ist ein ex-post-Regel-/Bilanzzusammenhang, keine nachgewiesene Prognosefähigkeit.
- **k·Δf:** Ein besonders hoher Treffer, aber bewusst als Plausibilitätskontrolle geführt. Die Frequenzabweichung steckt bereits in der veröffentlichten Größe; keine unabhängige Entdeckung.
- **aFRR Soll/Ist:** Der neue direkte Vergleich zeigt, wie stark die beiden Veröffentlichungen gemeinsam schwanken und was nach Zeitkontrollen übrig bleibt. Unterschiede allein sind kein Nachweis einer Regelfehlfunktion.

- **Deutscher aFRR-Mindestarbeitspreis/H11:** In der Bonner Woche stärkerer lokaler Preiskandidat, der auch nach zusätzlicher Berücksichtigung von deutscher Last, örtlicher Spannung und belgischem Preis positiv bleibt. Keine Wiederholung an einem zweiten Messort möglich, da H11 in Mainz konstant ist. Halbzeit- und Leave-one-day-out-Kontrollen stehen im Ergebnisbericht; deren kurze Teilstichproben sind keine unabhängige Validierung. Mehrere deutsche Gebots-/Ergebnisreihen sind auf dieser Woche identisch und keine mehrfachen Bestätigungen.

Bei Soll/Ist liegt die Stundenmittelkorrelation hier ungefähr bei 0,998–0,999. Das kann kurze Trackingfehler innerhalb einer Stunde verdecken und belegt weder Sekundengenauigkeit noch die Fehlerfreiheit einer Regelung. Laut [Netztransparenz](https://www.netztransparenz.de/de-de/Regelenergie/Daten-Regelreserve/Aktivierte-Regelleistung) bezeichnet betriebliche aktivierte aFRR die physikalisch gelieferte Leistung aus den Anbieterdaten; qualitätsgesicherte Daten haben einen Abrechnungsbezug.

Die Definition von Difference als verbleibender ungewollter Austausch nach Regelenergie und Zusatzmaßnahmen ist im [Netztransparenz-Erläuterungsdokument, Abschnitt 4.3](https://www.netztransparenz.de/xspproxy/api/staticfiles/ntp-relaunch/dokumente/regelenergie/regelenergie%20%28%C3%BCs%29/rl-erlaeuterungen_ntp_20230710.pdf) beschrieben.

## Monatswerte der Beispiele

| Beispiel | Jul 2025 | Okt 2025 | Jul 2026 | Mainz vor Umstellung | Bonn |
|---|---:|---:|---:|---:|---:|
| Δ NRV-Saldo und Frequenz | -0,092 | -0,103 | -0,113 | -0,110 | +0,015 |
| Δ CE-Bilanzsaldo und Frequenz | -0,209 | -0,302 | -0,180 | -0,101 | -0,176 |
| Δ CE-Bilanzsaldo ohne Deutschland | -0,202 | -0,270 | -0,149 | -0,055 | -0,183 |
| PV-Änderung: Rohdaten und Tagesprofilkontrolle | +0,001 | +0,161 | +0,042 | +0,048 | +0,034 |
| aFRR-Sollwert und Frequenz | -0,130 | -0,289 | -0,319 | -0,175 | -0,388 |
| Aktivierte aFRR netto und Frequenz | -0,135 | -0,287 | -0,307 | -0,172 | -0,385 |
| Belgischer Preis und H11 in Bonn | – | – | – | – | +0,721 |
| Niederländischer Bilanzsaldo und Frequenz | -0,215 | -0,270 | -0,403 | -0,222 | -0,301 |
| Residuallaständerung und Frequenzunruhe | +0,211 | +0,385 | -0,098 | +0,518 | +0,624 |
| Deutsche Last und Betrag von H7 | – | – | – | +0,274 | +0,629 |
| Ungewollter Austausch und Frequenz | -0,459 | -0,279 | -0,420 | -0,403 | – |
| k·Δf: hohe Korrelation als Plausibilitätskontrolle | -0,799 | -0,701 | -0,837 | -0,614 | -0,845 |
| aFRR: Sollwert und tatsächliche Aktivierung | +0,999 | +0,999 | +0,998 | +0,998 | +0,998 |
| Änderung des CE-Ausgleichsenergiepreisindex | -0,190 | -0,299 | -0,288 | -0,159 | -0,164 |
| Deutscher aFRR-Mindestarbeitspreis und H11 | – | – | – | – | +0,766 |

Die Tabelle zeigt **r nach Tagesprofilabzug**, nicht gepoolte Werte. Rohwerte, Tagesmittelkontrolle, Halbzeitprüfungen, Tagesbootstrap und zusätzliche Bonner Kontrollen stehen vollständig in `daten/berichte/beispiele/auswertung.json` und im Methodenblatt der GUI.

## Reproduktion

```powershell
.venv/Scripts/python.exe tools/beispiele_aufbereiten.py
.venv/Scripts/python.exe tools/beispiele_bericht.py
.venv/Scripts/python.exe tools/beispiele_pruefen.py
```

Der Standardlauf arbeitet vollständig offline mit den versionierten GUI-Daten und `daten/konfiguration/beispiel-eingaben.json.gz`. Dieses Zusatzpaket enthält den echten deutschen A86-Anteil, den niederländischen Bilanzsaldo und den belgischen Preis aus den dokumentierten normierten Eingängen. `--prepare-inputs` benötigt deren ursprüngliche Analysedateien, ist für die Reproduktion aus dem Repository aber nicht erforderlich. `--publish-only` verwendet die bereits berechnete breite Suche; `--screen-only` veröffentlicht keine GUI-Beispiele. Der Stunden-Cache wird anhand aller Eingangsprüfsummen validiert. Anschließend GUI neu bauen.
