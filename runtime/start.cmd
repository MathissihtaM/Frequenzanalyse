@echo off
call "%~dp0node-finden.cmd" "%~1"
if errorlevel 1 exit /b 1
if not exist "%~1\editor\web\local-server.mjs" (
  echo Anwendungsdateien fehlen. Bitte den vollstaendigen Projektordner verwenden.
  exit /b 1
)
if not exist "%~1\editor\web\out\analytics\index.html" (
  echo Die fertige Benutzeroberflaeche fehlt.
  echo Bitte das vollstaendige Projekt erneut herunterladen oder aktualisieren.
  echo Fuer die Entwicklung: tools\GUI-bauen.cmd ausfuehren.
  exit /b 1
)
echo.
echo Frequenzanalyse wird gestartet ...
echo Der Browser oeffnet sich automatisch. Die Adresse erscheint gleich hier.
echo Dieses Fenster waehrend der Nutzung offen lassen.
echo Zum Beenden hier Strg+C druecken. Nur den Browser zu schliessen reicht nicht.
echo.
"%ANALYTICS_NODE%" "%~1\editor\web\local-server.mjs"
set "ANALYTICS_SERVER_EXIT=%ERRORLEVEL%"
if "%ANALYTICS_SERVER_EXIT%"=="130" exit /b 0
if "%ANALYTICS_SERVER_EXIT%"=="-1073741510" exit /b 0
exit /b %ANALYTICS_SERVER_EXIT%
