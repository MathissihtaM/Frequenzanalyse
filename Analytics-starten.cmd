@echo off
setlocal
cd /d "%~dp0editor\web" || exit /b 1

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js fehlt. Bitte Node.js 20.9 oder neuer installieren und dieses Skript erneut starten.
  pause
  exit /b 1
)

if not exist "out\analytics\index.html" (
  where npm >nul 2>nul
  if errorlevel 1 (
    echo npm fehlt. Bitte Node.js mit npm installieren.
    pause
    exit /b 1
  )
  if not exist "node_modules\next\dist\bin\next" (
    echo Installiere die GUI-Abhaengigkeiten ...
    call npm ci
    if errorlevel 1 goto failed
  )
  echo Erstelle die lokale GUI ...
  call npm run build:local
  if errorlevel 1 goto failed
)

echo Oeffne http://127.0.0.1:8766/analytics/
start "" "http://127.0.0.1:8766/analytics/"
node local-server.mjs
exit /b %errorlevel%

:failed
echo Der Start ist fehlgeschlagen. Die Fehlermeldung steht oben.
pause
exit /b 1
