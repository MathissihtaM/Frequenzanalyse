@echo off
setlocal
set "NODE_ARCH_FOR_ANALYTICS=x64"
if /I "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "NODE_ARCH_FOR_ANALYTICS=arm64"
if /I "%PROCESSOR_ARCHITEW6432%"=="ARM64" set "NODE_ARCH_FOR_ANALYTICS=arm64"

where node >nul 2>nul
if errorlevel 1 (
  for /d %%D in ("%~dp0node-v*-win-%NODE_ARCH_FOR_ANALYTICS%") do if exist "%%~fD\node.exe" set "PATH=%%~fD;%PATH%"
  where node >nul 2>nul
  if errorlevel 1 (
    for %%Z in ("%~dp0node-v*-win-%NODE_ARCH_FOR_ANALYTICS%.zip") do if not defined NODE_ZIP_FOR_ANALYTICS if exist "%%~fZ" (
      set "NODE_ZIP_FOR_ANALYTICS=%%~fZ"
      echo Entpacke die lokale Node.js-ZIP-Datei ...
      "%SystemRoot%\System32\tar.exe" -xf "%%~fZ" -C "%~dp0."
      if errorlevel 1 goto failed
    )
    for /d %%D in ("%~dp0node-v*-win-%NODE_ARCH_FOR_ANALYTICS%") do if exist "%%~fD\node.exe" set "PATH=%%~fD;%PATH%"
  )
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js fehlt. Lege das passende Windows-%NODE_ARCH_FOR_ANALYTICS%-ZIP neben Analytics-starten.cmd.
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

if not defined ANALYTICS_PORT set "ANALYTICS_PORT=8766"
echo Oeffne http://127.0.0.1:%ANALYTICS_PORT%/analytics/
if not "%ANALYTICS_NO_BROWSER%"=="1" start "" "http://127.0.0.1:%ANALYTICS_PORT%/analytics/"
node local-server.mjs
exit /b %errorlevel%

:failed
echo Der Start ist fehlgeschlagen. Die Fehlermeldung steht oben.
pause
exit /b 1
