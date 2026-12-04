@echo off
setlocal

where node >nul 2>nul
if errorlevel 1 (
  for /d %%D in ("%~dp0node-v*-win-*") do if exist "%%~fD\node.exe" set "PATH=%%~fD;%PATH%"
  where node >nul 2>nul
  if errorlevel 1 (
    for %%Z in ("%~dp0node-v*-win-*.zip") do if not defined NODE_ZIP_FOR_ANALYTICS if exist "%%~fZ" (
      set "NODE_ZIP_FOR_ANALYTICS=%%~fZ"
      echo Entpacke die lokale Node.js-ZIP-Datei ...
      "%SystemRoot%\System32\tar.exe" -xf "%%~fZ" -C "%~dp0."
      if errorlevel 1 goto failed
    )
    for /d %%D in ("%~dp0node-v*-win-*") do if exist "%%~fD\node.exe" set "PATH=%%~fD;%PATH%"
  )
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js fehlt. Lege das offizielle Windows-ZIP von Node.js neben Analytics-starten.cmd.
  pause
  exit /b 1
)

cd /d "%~dp0editor\web" || exit /b 1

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
