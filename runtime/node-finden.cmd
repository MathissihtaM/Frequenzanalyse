@echo off
rem Shared runtime lookup for the user launcher and the developer build.
set "ANALYTICS_NODE="
set "ANALYTICS_ARCH=x64"
if /I "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "ANALYTICS_ARCH=arm64"
if /I "%PROCESSOR_ARCHITEW6432%"=="ARM64" set "ANALYTICS_ARCH=arm64"
for /d %%D in ("runtime\node-v*-win-%ANALYTICS_ARCH%") do if exist "%%~fD\node.exe" set "ANALYTICS_NODE=%%~fD\node.exe"
if defined ANALYTICS_NODE exit /b 0
for /f "delims=" %%N in ('where node.exe 2^>nul') do if not defined ANALYTICS_NODE set "ANALYTICS_NODE=%%N"
if defined ANALYTICS_NODE exit /b 0
echo Die Node.js-Laufzeit fehlt.
if defined ANALYTICS_START_LOG >>"%ANALYTICS_START_LOG%" echo Node.js-Laufzeit fehlt. Architektur: %ANALYTICS_ARCH%
echo Bitte den vollstaendigen Projektordner verwenden oder Node.js installieren.
echo Bei Windows ARM64: das passende Node.js-ZIP nach runtime entpacken.
exit /b 1
