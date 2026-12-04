# Frequenz- und Marktdaten auswerten

Die lokale Analytics-GUI verbindet Messreihen zur Netzfrequenz, Spannung, THD und einzelnen Harmonischen mit historischen Strommarkt- und Regionaldaten. Quellen lassen sich kombinieren und mit Operatoren bearbeiten; Diagramme und eigene Auswertungen werden im Browser erstellt.

## Schnellstart unter Windows

1. [Node.js](https://nodejs.org/) **ab Version 20.9** mit npm installieren.
2. Dieses Repository herunterladen oder klonen.
3. `Analytics-starten.cmd` im Projektordner doppelklicken.

Beim ersten Start installiert das Skript die npm-Abhängigkeiten und erstellt die statische GUI. Das kann einige Minuten dauern. Danach öffnet sich `http://127.0.0.1:8766/analytics/` im Browser. Das Konsolenfenster muss während der Nutzung geöffnet bleiben; mit **Strg+C** beenden. Weitere Starts verwenden den vorhandenen Build und gehen entsprechend schneller.

Es wird **kein Python**, ENTSO-E-API-Key oder Powermonitor-Zugang für die GUI benötigt. Die verwendeten Zeitreihen sind im Repository enthalten. Der lokale Server bindet ausschließlich an `127.0.0.1`.

### Manueller Start oder andere Betriebssysteme

Im Verzeichnis `editor/web`:

```sh
npm ci
npm run check:data
npm run build:local
npm run serve:local
```

Danach `http://127.0.0.1:8766/analytics/` öffnen. Node.js und npm sind die einzigen Laufzeitvoraussetzungen. Wenn der Port belegt ist, kann der Server mit `ANALYTICS_PORT` auf einem anderen Port gestartet werden. Unter PowerShell beispielsweise: `$env:ANALYTICS_PORT=8767; npm run serve:local`.

Nach Änderungen an Quellcode oder Daten `npm run build:local` erneut ausführen und den Server neu starten. Für eine unveränderte Installation genügt `Analytics-starten.cmd`.

## Daten und Ablage

- `editor/web/public/lokal/*.json`: **alle 100 von der GUI verwendeten lokalen Datenreihen**, darunter Messwerte, Harmonische, Strommarkt, NRV, Ausgleichsenergiepreise und regionale Näherungen für Bonn und Mainz. Zusammen etwa 14,7 MiB. `npm run check:data` prüft, ob die im Quellenkatalog genannten Dateien vorhanden und lesbar sind.
- `editor/web/lib/zusatz-*.json` und `editor/web/lib/entsoe-catalog.ts`: Quellenkatalog und Anzeigenamen.
- `editor/web/lib/explorer-defaults.ts`: mitgelieferte Vorlagen.
- `editor/web/out/`: aus dem Quellcode und `public/` erzeugter Build; wird nicht versioniert.

Der Wind- und PV-Anteil an der Last wird in der GUI aus Solar, Offshore-Wind, Onshore-Wind und Last berechnet und hat deshalb keine eigene JSON-Datei. Regionale Erzeugungswerte sind **Schätzungen beziehungsweise Modelle** und keine gemessenen Einspeisungen. Die historischen Marktdaten im Repository sind ein fester Datenstand; der normale GUI-Start aktualisiert sie nicht automatisch.

Eigene Auswertungen werden lokal im Speicher des jeweiligen Browsers unter der lokalen Adresse abgelegt. Sie sind nicht Teil des Git-Repositories und erscheinen in einem anderen Browser oder auf einem anderen Rechner nicht automatisch.

Die ursprünglichen `.7z`-Messarchive, entpackte Rohdateien und explorative `results/`-Ausgaben sind für die GUI nicht erforderlich und werden nicht versioniert. Die Python-Skripte im Projektordner dienen nur der optionalen **Neuaufbereitung** solcher Daten. Für den normalen Start werden sie weder ausgeführt noch benötigt.

## Repository

Das Repository enthält den GUI-Quellcode und die vollständigen lokalen GUI-Daten unter `editor/web/public/lokal/`. Generierte Builds, `node_modules`, lokale Umgebungen und Roharchive stehen in `.gitignore`. Es ist kein Remote konfiguriert; ein späterer Push ist eine getrennte Entscheidung.
