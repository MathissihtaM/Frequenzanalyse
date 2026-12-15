@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "ERRORLEVEL="
pushd "%~dp0.." || exit /b 1
for %%P in (".") do set "ANALYTICS_PROJECT=%%~fP"
call runtime\node-finden.cmd
if errorlevel 1 goto failed
for %%N in ("%ANALYTICS_NODE%") do set "PATH=%%~dpN;%PATH%"
cd /d "%ANALYTICS_PROJECT%\editor\web" || goto failed
where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo npm fehlt. Fuer die Entwicklung wird Node.js mit npm benoetigt.
  goto failed
)
if not exist "node_modules\next\dist\bin\next" (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
call npm.cmd run check:data
if errorlevel 1 goto failed
call npm.cmd run build:local
if errorlevel 1 goto failed
echo.
echo Fertig. Analytics-starten.cmd startet die aktualisierte Anwendung.
popd
exit /b 0
:failed
echo Der GUI-Build ist fehlgeschlagen. Die Meldung steht oben.
popd
exit /b 1
