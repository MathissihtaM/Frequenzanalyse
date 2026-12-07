# Frequenz- und Marktdaten auswerten

Die lokale Analytics-GUI verbindet Messreihen zur Netzfrequenz, Spannung, THD und einzelnen Harmonischen mit historischen Strommarkt- und Regionaldaten. Quellen lassen sich kombinieren und mit Operatoren bearbeiten; Diagramme und eigene Auswertungen werden im Browser erstellt.

Im Variableneditor lassen sich unter „Operatoren auf das Ergebnis“ weitere Operatoren nach der mathjs-Verrechnung hinzufügen. Die Reihenfolge lautet: Operatoren je Quelle → mathjs-Formel beziehungsweise Summe → Ergebnisoperatoren. Diese Einstellungen werden mit der Auswertung gespeichert.

## Schnellstart unter Windows

1. Dieses Repository herunterladen oder klonen.
2. `Analytics-starten.cmd` im Projektordner doppelklicken.

Der fertige GUI-Build und das offizielle **Node.js 26.14.0 LTS für Windows x64** liegen bereits **entpackt** im Repository. Das Skript startet direkt den lokalen Server; es entpackt auf x64 nichts mehr. Dafür sind keine Adminrechte nötig. Sobald der Server läuft, öffnet sich die Adresse im Standardbrowser. Normalerweise ist das `http://127.0.0.1:8766/analytics/`; wenn der Port belegt ist, erscheint die tatsächlich verwendete Adresse im CMD-Fenster. Das Skript lädt beim normalen Start keine npm-Pakete herunter und baut nichts neu. Das Konsolenfenster muss während der Nutzung geöffnet bleiben; mit **Strg+C** beenden. Auf Windows ARM64 wird stattdessen das passende [ARM64-ZIP von Node.js](https://nodejs.org/en/download/) neben der CMD benötigt.

Der entpackte Ordner stammt aus `https://nodejs.org/dist/v26.14.0/node-v26.14.0-win-x64.zip` (SHA-256 des Originalarchivs: `3a86e25cddbf8d669289f91130c59ba6b0d4a0f4726a5a1d85f26ea50806920c`). Die Node.js-Lizenz liegt unter `node-v26.14.0-win-x64/LICENSE`.

Es wird **kein Python**, ENTSO-E-API-Key oder Powermonitor-Zugang für die GUI benötigt. Die verwendeten Zeitreihen sind im Repository enthalten. Der lokale Server bindet ausschließlich an `127.0.0.1`.

### Nutzung auf einem Terminalserver

Die CMD und der Browser müssen auf demselben Terminalserver laufen, am einfachsten in derselben Remotedesktop-Sitzung. `127.0.0.1` im Browser des eigenen Laptops verweist auf den Laptop und erreicht den Terminalserver nicht. Nach erfolgreichem Start die **im CMD-Fenster angezeigte Adresse** im Browser der Remotedesktop-Sitzung öffnen. Wenn mehrere Nutzer Port 8766 belegen, wählt Analytics automatisch einen freien lokalen Port. Der Starter unterstützt auch einen Projektordner auf einer UNC-Freigabe (`\\server\freigabe\...`): `pushd` bindet sie vorübergehend als Laufwerk ein. Auf der Freigabe müssen Leserechte für die Anwendung und Schreibrechte für `editor/web/saved-evaluations.json` vorhanden sein. Jeder Nutzer sollte einen eigenen Repository-Klon verwenden, weil „Meine Auswertungen“ in dieser Datei gespeichert werden.

Falls die CMD wegen eines Startfehlers nicht läuft, bleibt sie nun mit der Fehlermeldung offen. Alternativ ein bereits geöffnetes `cmd.exe` verwenden, in den Projektordner wechseln und `Analytics-starten.cmd` dort ausführen. Beim Abmelden von der Remotedesktop-Sitzung wird der Serverprozess beendet; danach die CMD erneut starten. Für Zugriff aus einem Browser auf einem anderen Rechner wäre eine gesondert abgesicherte Verbindung nötig; der normale Start gibt den Server bewusst nicht im Netzwerk frei.

### Manueller Start oder andere Betriebssysteme

Im Verzeichnis `editor/web` genügt für den mitgelieferten Build:

```sh
node local-server.mjs
```

Danach `http://127.0.0.1:8766/analytics/` öffnen. Node.js ist die einzige Laufzeitvoraussetzung. Wenn der Port belegt ist, kann der Server mit `ANALYTICS_PORT` auf einem anderen Port gestartet werden. Unter PowerShell beispielsweise: `$env:ANALYTICS_PORT=8767; node local-server.mjs`.

Nur nach Änderungen an Quellcode oder den eingebundenen Daten neu bauen: im Verzeichnis `editor/web` zuerst `npm ci`, anschließend `npm run check:data` und `npm run build:local`. Danach den Server neu starten. `Analytics-starten.cmd` baut nur dann selbst, wenn der mitgelieferte Build fehlt.

## Daten und Ablage

Zusätzlich zu den eigenen Messkampagnen sind Juli 2025, Oktober 2025 und Juli 2026 als Vergleichsmonate auswählbar. Ihre Netzfrequenz stammt von Energy-Charts / Fraunhofer ISE in Freiburg. Quelle, Berechnung, Datenlücken und Grenzen der regionalen Modelle sind in [COMPARISON_DATA.md](COMPARISON_DATA.md) beschrieben.

„Netzfrequenz“ zeigt für alle Messreihen Mittelwerte je 1 Minute aus den ursprünglichen Messpunkten. Der Operator für die Ausgleichsgeradensteigung bleibt bei festen 15-Minuten-Blöcken und verwendet die separat gespeicherten Steigungen aus den Rohmessungen.

Neben den deutschen Reihen stehen kontinentaleuropäische Erzeugungs-, Last- und Bilanzsummen sowie daraus berechnete Anteile und Preisindizes zur Verfügung. **Türkei, Ukraine und Nordafrika sind vollständig aus dem Auswertungsgebiet ausgeschlossen.** Innerhalb dieses Gebiets bleiben die Reihen wegen weiterer Meldelücken **Teilsummen mit dokumentierter Gebietsabdeckung**. Berechnung, Grenzen und Reproduktion: [KONTINENTALEUROPA.md](KONTINENTALEUROPA.md).

- `editor/web/public/lokal/*.json`: **alle von der GUI verwendeten lokalen Datenreihen**, darunter Messwerte, Harmonische, deutsche und kontinentaleuropäische Marktdaten, NRV, Ausgleichsenergiepreise und regionale Näherungen für Bonn und Mainz. `npm run check:data` prüft, ob die im Quellenkatalog genannten Dateien vorhanden und lesbar sind, und zeigt Anzahl und Speicherbedarf.
- `editor/web/lib/zusatz-*.json` und `editor/web/lib/entsoe-catalog.ts`: Quellenkatalog und Anzeigenamen.
- `editor/web/lib/explorer-defaults.ts`: mitgelieferte Vorlagen.
- `editor/web/saved-evaluations.json`: eigene Auswertungen aus „Meine Auswertungen“, einschließlich Namen, Ordnern, Quellen, Operatoren und Darstellung. Der lokale Server aktualisiert diese Datei beim Speichern oder Löschen.
- `editor/web/out/`: aus dem Quellcode und `public/` erzeugter Build; wird für den schnellen Start mitversioniert.

Der Wind- und PV-Anteil an der Last wird in der GUI aus Solar, Offshore-Wind, Onshore-Wind und Last berechnet und hat deshalb keine eigene JSON-Datei. Regionale Erzeugungswerte sind **Schätzungen beziehungsweise Modelle** und keine gemessenen Einspeisungen. Die historischen Marktdaten im Repository sind ein fester Datenstand; der normale GUI-Start aktualisiert sie nicht automatisch.

Eigene Auswertungen werden im Repository in `editor/web/saved-evaluations.json` abgelegt und zusätzlich für den schnellen Zugriff im Browser zwischengespeichert. Bereits vorhandene Browser-Auswertungen werden beim ersten Öffnen der GUI einmalig in die Projektdatei übernommen. Änderungen an dieser Datei werden beim nächsten **Git-Commit und Push** mitgenommen; Speichern in der GUI allein löst keinen Git-Push aus. Auf einem anderen Rechner sind die Auswertungen nach einem Git-Pull und dem Start der GUI verfügbar.

Die ursprünglichen `.7z`-Messarchive, entpackte Rohdateien und explorative `results/`-Ausgaben sind für die GUI nicht erforderlich und werden nicht versioniert. Die Python-Skripte im Projektordner dienen nur der optionalen **Neuaufbereitung** solcher Daten. Für den normalen Start werden sie weder ausgeführt noch benötigt.

## Repository

Das Repository enthält den GUI-Quellcode, den fertigen Build und die vollständigen lokalen GUI-Daten unter `editor/web/public/lokal/`. `node_modules`, lokale Umgebungen und Roharchive stehen in `.gitignore`. Nach einem erneuten Build gehört der aktualisierte Inhalt von `editor/web/out/` in denselben Commit wie die Quellcodeänderung.
