# Frequenzanalyse

## Starten

1. Den **vollständigen Projektordner** herunterladen und gegebenenfalls entpacken.
2. **`Analytics-starten.cmd` doppelklicken.** Die Anwendung öffnet sich im Browser.
3. Das Konsolenfenster während der Nutzung geöffnet lassen. Zum Beenden dort **Strg+C** drücken.

Für die normale Nutzung sind keine Installation, keine Adminrechte, kein Python und kein API-Schlüssel nötig. Die benötigte Windows-x64-Laufzeit und die aufbereiteten Daten werden mitgeliefert. Die Anwendung lädt beim Start keine neuen Mess- oder Marktdaten herunter.

**Die CMD ist der Einstieg; die Unterordner gehören dazu.** Die Startdatei allein auf einen anderen Rechner zu kopieren reicht nicht. Bei Windows ARM64 wird die passende Node.js-Laufzeit benötigt; Hinweise stehen unter [Technik und Entwicklung](docs/ENTWICKLUNG.md).

## Auswertungen speichern

„Meine Auswertungen“ speichert Änderungen in `editor/web/saved-evaluations.json`. Diese Datei beim Aktualisieren oder Umziehen des Projekts sichern und übernehmen. Speichern in der Anwendung führt keinen Git-Push aus.

## Wenn sich nichts öffnet

- Das Konsolenfenster zeigt die Adresse und mögliche Fehlermeldungen. Die angezeigte Adresse im Browser öffnen.
- Nur den Browser zu schließen beendet den Server nicht. Zum Beenden Strg+C im zugehörigen Konsolenfenster drücken.
- Fehlen Anwendungsdateien, das vollständige Projekt erneut herunterladen. Ein Entwicklungs-Build ist für die normale Nutzung nicht erforderlich.
- Startfehler werden zusätzlich in `%TEMP%\Frequenzanalyse-start.log` protokolliert. Diesen Pfad in die Explorer-Adresszeile eingeben, um das Protokoll zu öffnen.
- Schließt das Fenster trotzdem sofort: im Projektordner ein Terminal öffnen und `cmd /k Analytics-starten.cmd` ausführen. Das hält die Konsole auch nach einem frühen Fehler offen.

## Auf einem Terminalserver

Startdatei und Browser in derselben Remotedesktop-Sitzung öffnen. Jeder Nutzer sollte einen eigenen Projektordner verwenden, damit die gespeicherten Auswertungen getrennt bleiben. Ist der Standardport belegt, erscheint eine andere lokale Adresse im Konsolenfenster. Eine nur getrennte Sitzung kann weiterlaufen; die Anwendung vor dem Trennen mit Strg+C beenden.

## Für Wartung und Entwicklung

Unter **Geprüfte Beispiele** gibt es kommentierte Vergleiche mit Rohwerten und Kontrollrechnungen. Auswahl und aktuelle Ergebnisse stehen in [Beispiel-Auswertungen](docs/BEISPIELE.md). Die berechneten Beispieldaten sind separat gekennzeichnet; persönliche Auswertungen bleiben erhalten.

| Ordner | Inhalt |
|---|---|
| `editor/web/` | Anwendung, fertige Benutzeroberfläche und GUI-Daten |
| `runtime/` | Mitgelieferte Node.js-Laufzeit und interne Starthelfer |
| `tools/` | Datenaufbereitung, Prüfungen und `GUI-bauen.cmd` |
| `daten/` | Importberichte und Konfiguration für die Datenaufbereitung |
| `docs/` | Technische Dokumentation und Erläuterungen zu den Quellen |
| `analysis/` | Fachliche Analysen |

Die Startdatei braucht nur `runtime/` und `editor/web/`. Werkzeuge und Quellendokumentation sind unter [Technik und Entwicklung](docs/ENTWICKLUNG.md) beschrieben.
