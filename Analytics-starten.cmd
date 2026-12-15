@echo off
setlocal EnableExtensions DisableDelayedExpansion
rem Do not let an inherited environment value hide CMD's actual exit status.
set "ERRORLEVEL="
title Frequenzanalyse
pushd "%~dp0" || goto mount_failed
if not defined ANALYTICS_START_LOG set "ANALYTICS_START_LOG=%TEMP%\Frequenzanalyse-start.log"
>>"%ANALYTICS_START_LOG%" echo === Frequenzanalyse: Start ===
if not exist "runtime\start.cmd" goto incomplete
if not exist "runtime\node-finden.cmd" goto incomplete
if not exist "runtime\start.mjs" goto incomplete
rem No absolute paths in CALL: CALL would expand percent signs a second time.
call runtime\start.cmd
set "ANALYTICS_EXIT=%ERRORLEVEL%"
>>"%ANALYTICS_START_LOG%" echo Ende mit Code %ANALYTICS_EXIT%
popd
if "%ANALYTICS_EXIT%"=="0" exit /b 0
echo.
echo Analytics konnte nicht gestartet werden. Hinweise stehen oben.
echo Weitere Hilfe: README.md und docs\ENTWICKLUNG.md
echo Startprotokoll: "%ANALYTICS_START_LOG%"
pause
exit /b %ANALYTICS_EXIT%

:incomplete
echo Interne Startdateien fehlen. Bitte den vollstaendigen Projektordner kopieren.
>>"%ANALYTICS_START_LOG%" echo Interne Startdateien fehlen.
popd
echo Startprotokoll: "%ANALYTICS_START_LOG%"
pause
exit /b 1

:mount_failed
echo Der Projektordner oder die Netzwerkfreigabe konnte nicht geoeffnet werden.
pause
exit /b 1
