@echo off
setlocal
pushd "%~dp0" || goto mount_failed
set "ANALYTICS_ROOT=%CD%\"
set "NODE_ZIP_FOR_ANALYTICS="
set "NODE_ARCH_FOR_ANALYTICS=x64"
if /I "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "NODE_ARCH_FOR_ANALYTICS=arm64"
if /I "%PROCESSOR_ARCHITEW6432%"=="ARM64" set "NODE_ARCH_FOR_ANALYTICS=arm64"

for /d %%D in ("%ANALYTICS_ROOT%node-v*-win-%NODE_ARCH_FOR_ANALYTICS%") do if exist "%%~fD\node.exe" set "PATH=%%~fD;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  for %%Z in ("%ANALYTICS_ROOT%node-v*-win-%NODE_ARCH_FOR_ANALYTICS%.zip") do if not defined NODE_ZIP_FOR_ANALYTICS if exist "%%~fZ" (
    set "NODE_ZIP_FOR_ANALYTICS=%%~fZ"
    echo Entpacke die lokale Node.js-ZIP-Datei ...
    "%SystemRoot%\System32\tar.exe" -xf "%%~fZ" -C "%ANALYTICS_ROOT%."
    if errorlevel 1 goto failed
  )
  for /d %%D in ("%ANALYTICS_ROOT%node-v*-win-%NODE_ARCH_FOR_ANALYTICS%") do if exist "%%~fD\node.exe" set "PATH=%%~fD;%PATH%"
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js fehlt. Lege das passende Windows-%NODE_ARCH_FOR_ANALYTICS%-ZIP neben Analytics-starten.cmd.
  goto failed
)

cd /d "%ANALYTICS_ROOT%editor\web" || goto failed

if not exist "out\analytics\index.html" (
  where npm >nul 2>nul
  if errorlevel 1 (
    echo npm fehlt. Bitte Node.js mit npm installieren.
    goto failed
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

echo Starte Analytics. Die Adresse erscheint nach erfolgreichem Serverstart.
node local-server.mjs
if errorlevel 1 goto failed
popd
exit /b 0

:failed
echo Der Start ist fehlgeschlagen. Die Fehlermeldung steht oben.
pause
popd
exit /b 1

:mount_failed
echo Der Projektordner oder die Netzwerkfreigabe konnte nicht geoeffnet werden.
pause
exit /b 1
