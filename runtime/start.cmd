@echo off
call runtime\node-finden.cmd
if errorlevel 1 exit /b 1
echo.
echo Frequenzanalyse wird gestartet ...
echo Der Browser oeffnet sich automatisch. Die Adresse erscheint gleich hier.
echo Dieses Fenster waehrend der Nutzung offen lassen.
echo Zum Beenden hier Strg+C druecken. Nur den Browser zu schliessen reicht nicht.
echo.
"%ANALYTICS_NODE%" runtime\start.mjs
set "ANALYTICS_SERVER_EXIT=%ERRORLEVEL%"
if defined ANALYTICS_START_LOG >>"%ANALYTICS_START_LOG%" echo Node-Start oder Server beendet mit Code %ANALYTICS_SERVER_EXIT%
if "%ANALYTICS_SERVER_EXIT%"=="130" exit /b 0
if "%ANALYTICS_SERVER_EXIT%"=="-1073741510" exit /b 0
exit /b %ANALYTICS_SERVER_EXIT%
