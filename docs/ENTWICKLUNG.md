# Technik und Entwicklung

Die Kurzanleitung für Anwender steht in der [README](../README.md). Alle folgenden Befehle werden aus dem Projektordner ausgeführt, sofern nicht anders angegeben.

## Struktur

- `Analytics-starten.cmd`: einziger Einstieg für die normale Windows-Nutzung; unterstützt mit `pushd` auch UNC-Projektpfade.
- `runtime/start.cmd`, `runtime/node-finden.cmd`: interne Laufzeitsuche und Aufruf von `runtime/start.mjs`. Die lokale Laufzeit hat Vorrang vor einer installierten Node-Version. Die CMD-Aufrufe bleiben relativ zum zuvor mit `pushd` geöffneten Projektordner, damit `CALL` Prozentzeichen im Zielpfad nicht nochmals expandiert. Delayed Expansion wird deaktiviert und eine mögliche Umgebungsvariable `ERRORLEVEL` lokal entfernt.
- `runtime/start.mjs`: ermittelt Pfade über die eigene Datei-URL, prüft die benötigten Anwendungsdateien und lädt den Server. Startmeldungen und Fehler landen zusätzlich im Benutzerprotokoll `%TEMP%\Frequenzanalyse-start.log`. Es werden keine Schlüssel oder vollständigen Umgebungsvariablen protokolliert. Der Server exportiert hierfür seine Serverinstanz; ein leerer/veralteter Server darf keinen erfolgreichen Start vortäuschen.
- `runtime/node-v26.14.0-win-x64/`: mitgelieferte Laufzeit; Lizenz im Unterordner `LICENSE`. Das Originalarchiv stammt aus `https://nodejs.org/dist/v26.14.0/node-v26.14.0-win-x64.zip`, SHA-256 `3a86e25cddbf8d669289f91130c59ba6b0d4a0f4726a5a1d85f26ea50806920c`.
- `editor/web/out/`: fertiger, mitversionierter GUI-Build; beim normalen Start weder Installation noch Neubau. Fehlt er, zeigt der Starter eine Hilfe an.
- `editor/web/public/lokal/`: alle GUI-Zeitreihen; Datenlücken und Quelleninformationen bleiben erhalten.
- `editor/web/saved-evaluations.json`: eigene Auswertungen. Beim Umzug sichern und übernehmen. Browserdaten sind zusätzlich an die jeweilige lokale Adresse gebunden.
- `tools/`: Python-Aufbereitung und Diagnose. Die Werkzeuge ermitteln den Projektpfad über `projektpfade.py`; der Aufruf funktioniert auch aus einem anderen Arbeitsverzeichnis.
- `daten/berichte/`: Import- und Abdeckungsberichte; `daten/konfiguration/`: Eingabekonfiguration. Nicht versionierte Zwischenstände liegen in `daten/arbeitsdaten/` und `.comparison-cache/`.
- `analysis/`: vorhandene Fachanalysen. Historische Berichte behalten ihre damaligen Befehle und Pfadangaben als Dokumentation des jeweiligen Laufs.

## GUI neu bauen

Unter Windows `tools/GUI-bauen.cmd` ausführen. Dieses Entwicklungswerkzeug installiert bei fehlenden Abhängigkeiten über `npm ci`, prüft die lokalen Daten und baut die GUI. Quellcode und neuer Inhalt von `editor/web/out/` gehören in denselben Commit.

Alternativ im Verzeichnis `editor/web` mit Node.js und npm im PATH:

```sh
npm ci
npm run check:data
npm run build:local
```

Bei reinen Änderungen an Starthelfern und Python-Werkzeugen ist kein neuer GUI-Build erforderlich.

## Messort korrigieren

Die Beschriftungen der Messreihen stehen in `editor/web/lib/measurement-runs.ts` (`label`). Die Zuordnung zu den Regionaldaten steht separat in `tools/messort_quellen.py` (`RUNS`: `mainz` oder `bonn`). Die Kurzreihen vom 5. und 5.–6. November wurden in Bonn gemessen; dies ist vom Nutzer bestätigt.

Nach einer Änderung beider Stellen aus dem Projektordner ausführen:

```powershell
python tools/messort_quellen.py --messort-only
tools/GUI-bauen.cmd
```

Der erste Befehl setzt die fünf Quellen „am Messort“ aus den bereits vorhandenen lokalen Regionaldaten neu zusammen, ohne Downloads oder zusätzliche Python-Pakete. Der GUI-Build übernimmt die Beschriftungen und Daten in `editor/web/out/`. Eine reine Textänderung am Label korrigiert nur die Anzeige, nicht die Regionaldaten. Anschließend den Server neu starten und die Browserseite neu laden. Zum Übertragen auf andere Geräte den vollständigen aktualisierten Projektordner kopieren.

## Server und Terminalserver

Manueller Start mit `runtime/node-v26.14.0-win-x64/node.exe editor/web/local-server.mjs`; unter anderen Betriebssystemen mit installiertem Node.js entsprechend `node editor/web/local-server.mjs`. Python ist für den normalen Server nicht erforderlich. `tools/analytics_server.py` ist der frühere optionale Matplotlib-Server und wird vom Starter nicht verwendet.

Der Server bindet ausschließlich an `127.0.0.1`, normalerweise Port 8766. Nur bei belegtem Standardport wird ein freier Ersatzport gewählt. Ein explizites `ANALYTICS_PORT` verhindert diesen automatischen Wechsel. Beispiel in PowerShell:

```powershell
$env:ANALYTICS_PORT = '8767'
.\Analytics-starten.cmd
```

Startdatei und Browser müssen auf demselben Terminalserver laufen. Eine getrennte RDP-Sitzung kann Prozesse weiter ausführen. Strg+C beendet den Server; das Schließen des Browsers allein reicht nicht. Pro Nutzer ein eigener Projektordner und bei Bedarf ein fest zugewiesener Port. Auf einer UNC-Freigabe sind Leserechte für die Anwendung und Schreibrechte für die Datei mit den eigenen Auswertungen erforderlich.

Für Windows ARM64 das offizielle passende Node.js-ZIP nach `runtime/` entpacken, sodass `runtime/node-v…-win-arm64/node.exe` existiert. Eine bereits installierte Node.js-Laufzeit kann ebenfalls verwendet werden.

## Datenaufbereitung und Prüfungen

Die Aufbereitung benötigt Python und je Werkzeug zusätzliche Pakete; `tools/requirements.txt` listet sie. Einige Werkzeuge greifen auf Rohmessungen, ENTSO-E-Zugang oder das benachbarte Weeter-Projekt zu. Diese Voraussetzungen gelten nur für die Neuaufbereitung, nicht für die Nutzung der fertigen GUI.

```powershell
.venv/Scripts/python.exe -m unittest discover -s tools -p "test_*.py"
.venv/Scripts/python.exe tools/plattformen_entsoe_pruefen.py
.venv/Scripts/python.exe tools/regelleistung_pruefen.py
runtime/node-v26.14.0-win-x64/node.exe --test tools/tests/start.test.mjs
runtime/node-v26.14.0-win-x64/node.exe --test editor/web/continental-data.test.mjs editor/web/drift-europa-data.test.mjs
```

Die Starttests benutzen eigene temporäre Projektordner und Serverprozesse. Sie prüfen den CMD-Aufruf mit Leerzeichen und fremdem Arbeitsverzeichnis, verständliche Startfehler, Portkonflikte und die Freigabe des Testports nach Prozessende. UNC-Zugriffe und echte Tastatureingaben in fremden Terminalserver-Sitzungen werden damit nicht nachgestellt.

Weitere Startregressionen prüfen kopierte Projektpfade mit `&`, Klammern, Prozentzeichen, Ausrufezeichen und Umlauten sowie aktivierte Delayed Expansion und eine übernommene `ERRORLEVEL=0`-Variable. Unvollständige Kopien müssen einen Fehlerstatus und einen Protokolleintrag erzeugen. Falls Windows die CMD bereits vor ihrer ersten Zeile blockiert oder verändert, hilft der Aufruf `cmd /k Analytics-starten.cmd` aus einem geöffneten Terminal im Zielordner beim Ablesen der Meldung.

Details zu Quellen und Reproduktion: [Vergleichszeiträume](COMPARISON_DATA.md), [Kontinentaleuropa](KONTINENTALEUROPA.md), [Regelleistung](REGELLEISTUNG.md), [IGCC, PICASSO und MARI](PLATTFORMEN_ENTSOE.md).
