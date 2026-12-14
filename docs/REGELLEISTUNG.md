# Regelreserve und Regelenergie in Analytics

Die Erweiterung bezieht sich auf sämtliche konfigurierten Messzeiträume in `editor/web/lib/measurement-runs.ts`: Juli/Oktober 2025, Juli 2026, das September-Driftfenster sowie die Messungen im Oktober/November 2026. Monatsarchive werden vollständig heruntergeladen; die GUI enthält ausschließlich Werte innerhalb der Messzeiträume. Historische Datenlücken werden nicht aufgefüllt.

Stand 9. Dezember 2026: **580 zusätzliche Katalogreihen mit 8.467.963 Werten** (216 Netztransparenz-Reihen und 364 Marktreihen). Die neuen GUI-Datendateien benötigen zusammen rund **239 MiB**. Die beiden Sekundenquellen enthalten jeweils **189.480 Minutenmittel**. Es wurden 106 Monatsdateien und 268 nicht leere Tagesübersichten geladen; aus den anonymen Regelarbeitsarchiven liegen 19.111.225 Gebotszeilen innerhalb der Messfenster vor. Rohdatenabgleich, NRV-Lücken, Deutschland-/Regelzonensummen und Sommer-/Winterzeitzuordnung wurden geprüft.

## Quellen und Inhalt

Laut [Datenwegweiser der ÜNB](https://www.regelleistung.net/de-de/Daten/Wo-finde-ich-welche-Daten) veröffentlicht regelleistung.net Angebotsdaten; Netztransparenz veröffentlicht Abruf- und Abrechnungsdaten. Beide gehören deshalb zu dieser Erweiterung.

| Datenfamilie | Inhalt und Auflösung |
|---|---|
| Sekundenarchive | SRL-/aFRR-Sollwert und ÜNB-Frequenz, jeweils als 60-Sekunden-Mittel |
| NRV und Regelzonensalden | Minütlicher NRV, betriebliche und qualitätsgesicherte Viertelstundenwerte, vier Regelzonen |
| NRV-Ampel | Je veröffentlichtem Zustand eine binäre Minutenreihe: 1 = dieser Zustand, 0 = anderer veröffentlichter Zustand; unbekannte Minuten bleiben Lücken |
| Aktivierte Regelreserve | aFRR/mFRR, positiv/negativ, Deutschland und vier ÜNB, betrieblich/qualitätsgesichert |
| k·Δf | Veröffentlichter frequenzabhängiger Datenpunkt, betrieblich/qualitätsgesichert; keine unabhängige Messung tatsächlich erbrachter FCR |
| Optimierte Reserve | aFRR/mFRR, Richtungen und Regelzonen, beide Veröffentlichungsstände; erfüllte mFRR-Nachfrage |
| Ungewollter Austausch | Difference, Richtungen und Regelzonen, beide Veröffentlichungsstände |
| Sondermaßnahmen | Zusatzmaßnahmen, Nothilfe, abschaltbare Lasten |
| Ausgleichsenergiepreise | reBAP, AEP-Module und ihre finanzielle Wirkung, AEP-Schätzer, ID-AEP, VoAA |
| MOL-Abweichungen | Veröffentlichte mFRR-Indikatoren und numerische Felder der aFRR-Ereignisliste; Rohdateien bewahren auch textliche Ereignisangaben |
| Ausschreibungen | FCR/aFRR/mFRR/AbLaV, Leistungs- und Arbeitsmarkt, Bedarfe, Kernanteile und veröffentlichte Länder-/Regelzonenwerte |
| Ergebnisse | Veröffentlichte Mindest-, Mittel- und Grenzpreise, angebotene/bezuschlagte Mengen und Import-/Exportwerte |
| Austauschgrenzen | Maximale Austauschmengen mit beschaffendem und verkaufendem Land |
| Anonyme Gebote | Komplette Originalarchive im Cache; GUI: Zahl veröffentlichter Gebote, veröffentlichte Angebots-/Zuschlagsmengen, Preisminimum/-maximum und mengengewichtete Preise, nach Produkt, Richtung und veröffentlichtem Land |
| Tagesübersichten | Öffentliche aFRR-/mFRR-Arbeitsmarktübersichten mit Bedarf, angebotener Menge und Preiskennzahlen; ergänzen fehlende Monatsübersichten |

Deutschlandwerte werden nicht zu den vier deutschen Regelzonen addiert. Länderwerte der Kooperationen sind einzelne Reihen und keine zusätzlichen deutschen Mengen. Angebots- und Ausschreibungspreise sind keine Aktivierungspreise. Die anonymen Angebotslisten bilden nur die tatsächlich veröffentlichte Gebotsmenge ab, nicht zwingend das gesamte unbezuschlagte Angebot.

Bei anonymen Regelarbeitsgeboten bleibt die veröffentlichte Zahlungsrichtung (`PROVIDER_TO_GRID` bzw. `GRID_TO_PROVIDER`) als getrennte Gruppe erhalten. Die ursprünglichen Preisbeträge werden nicht ohne diese Unterscheidung gemischt. Bei offiziellen Tagesübersichten bleiben die vom Portal gelieferten Vorzeichen und Bezeichnungen für Preisextrema unverändert; bei negativer Reserve folgen diese der Angebots-/Merit-Order-Logik und müssen nicht wie numerisch aufsteigende Minima und Maxima aussehen.

## Zeitraster und Qualität

- Alle GUI-Zeitstempel sind UTC am Intervallanfang. Deutsche Produktintervalle werden mit Europe/Berlin einschließlich Zeitumstellung interpretiert. Viertelstundenindizes laufen am Herbst-Zeitumstellungstag über 100 Intervalle; beide Ausprägungen der wiederholten Stunde bleiben erhalten.
- Die beiden Sekundenarchive werden zu arithmetischen Mitteln in festen UTC-Minuten zusammengefasst. Eine Minute benötigt mindestens 57 unterschiedliche gültige Sekunden; je Minute wird die tatsächlich vorhandene Anzahl gespeichert. Keine Interpolation. Sekündliche Originaldaten bleiben nur als komprimierte ZIP-Archive im ignorierten Cache erhalten.
- Vierstündige Produkte gelten konstant über ihr Lieferintervall und werden auf dem Viertelstundenraster dargestellt. `nativeResolutionSeconds` dokumentiert die ursprüngliche Dauer. Die Wiederholungen sind keine zusätzlichen unabhängigen Beobachtungen. Beim Summieren von Produktbeträgen darf ein vierstündiger Wert nicht sechzehnmal gezählt werden.
- Preis- und Leistungseinheiten bleiben wie veröffentlicht, insbesondere EUR/MWh, EUR/MW oder EUR/MW/h. Positive/negative Richtungsbeträge werden nicht automatisch zu einem Saldo umgerechnet.
- Mehrere Ausschreibungsrunden bleiben in getrennten Reihen. Fehlende, nicht ermittelte (`N.E.`) und unterdrückte Werte bleiben fehlend; vorhandene echte Nullwerte bleiben erhalten.
- aFRR-MOL-Daten sind teilweise ereignisbezogen. Einzelne Meldungen sind keine lückenlose reguläre Messreihe; die vollständigen Textinformationen stehen in den Originalexporten.
- Die ÜNB-Frequenz ist eine zusätzliche Quelle. Sie ersetzt die bisherigen eigenen bzw. Freiburger Frequenzmessungen nicht. Ein SRL-Sollwert ist ein Aktivierungssignal, keine Messung der tatsächlichen Erbringung.

Diese Daten rekonstruieren weder den vollständigen geschlossenen FRCE noch einen unbekannten Reglerzustand und belegen für sich keine Ursache einer Frequenzabweichung.

## Grenzen des Umfangs

Der Import übernimmt die gefundenen numerischen Exportreihen und sämtliche im öffentlichen Monatsdateiverzeichnis gefundenen Marktarchive für die sechs betroffenen Monate. Grafische Duplikate wie Histogramme und Punktewolken werden nicht als zusätzliche Messreihen importiert. Leere numerische Spalten erzeugen keine künstlichen GUI-Reihen.

Das [IGCC-Altdatenarchiv](https://www.netztransparenz.de/de-de/Regelenergie/Altdaten-Archiv/IGCC-Datenpunkte) enthält Daten bis Oktober 2022 und überschneidet sich nicht mit den Messungen 2025/2026. Aktuelle gebietsbezogene IGCC-/PICASSO-/MARI-Mengen, Preise und Ereignisveröffentlichungen ergänzt der separate [ENTSO-E-Import](PLATTFORMEN_ENTSOE.md). Seine Abdeckung, API-Ablehnungen und Grenzen stehen im dort beschriebenen Bericht. Anbieter-PQ-Nachweise und interne Erbringungsdaten sind keine öffentlich verfügbaren vollständigen Zeitreihen.

## Bedienung und Reproduktion

Die neuen Quellen stehen im Bereich Markt unter **Regelenergie · …**. Vorlagen „aFRR-Sollwert und Netzfrequenz“, „ÜNB-Frequenz und bisherige Frequenzquelle“ und „Aktivierte aFRR positiv und Netzfrequenz“ erleichtern den Einstieg.

1. `.venv/Scripts/python.exe tools/regelleistung_probe.py` aktualisiert die öffentlich eingebetteten Exportkonfigurationen.
2. `.venv/Scripts/python.exe tools/regelleistung_aufbereiten.py --download --seconds` importiert Netztransparenz. Ohne `--download` wird der Cache verwendet. Ohne `--seconds` bleiben bereits importierte Sekunden-Minutenmittel erhalten.
3. `.venv/Scripts/python.exe tools/regelmarkt_aufbereiten.py --download` importiert Marktarchive und Tagesübersichten. `--reuse-bids` verwendet bereits aufbereitete Gebotskennzahlen wieder und liest die übrigen Quellen erneut.
4. `.venv/Scripts/python.exe tools/regelleistung_pruefen.py` prüft Zeitfenster, Rohdatenmittel, NRV-Lücken, doppelte Herbststunde und Importfehler. `node editor/web/check-local-data.mjs` prüft den vollständigen lokalen Datenkatalog.
5. In `editor/web`: `npm run build:local` aktualisiert die statische GUI, die `Analytics-starten.cmd` ausliefert.

Benötigt werden Python mit `tzdata`, `openpyxl` (unabhängiger Quellenvergleich) und `python-calamine` (typisierter Leser der großen Archive). GUI und Server benötigen danach weder Python-Pakete noch Netzzugang für diese Daten.

Maschinenlesbare Nachweise: `daten/berichte/regelleistung-import-report.json` und `daten/berichte/regelmarkt-import-report.json`. Sie enthalten Quellspalten, Dateinamen, Prüfsummen, Punktzahlen sowie Abruf-/Importfehler. Originalantworten liegen ausschließlich im ignorierten `.comparison-cache/regelleistung/`. Die Kataloge und Quellenbeschreibungen liegen in `editor/web/lib/zusatz-regelleistung.json`, `zusatz-regelmarkt.json`, `regelleistung-info.json` und `regelmarkt-info.json`.

## Bestehende Testeinschränkung

Die ältere Datei `editor/web/lib/explorer-defaults.test.ts` enthält drei Prüfungen zu `market-prices` und `load-forecasts`, die im bestehenden lokalen Katalog benötigte Quellen nicht finden (`undefined.config`). Die Definitionen und diese Tests wurden durch den Datenimport nicht geändert. Die eigene Prüfung `editor/web/lib/regelleistung-catalog.test.ts` kontrolliert die neuen Vorlagen, Quelleninformationen und die feste räumliche Zuordnung separat.
