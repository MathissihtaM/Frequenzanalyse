@echo off
setlocal
title Frequenzanalyse
pushd "%~dp0" || goto mount_failed
call "%CD%\runtime\start.cmd" "%CD%"
set "ANALYTICS_EXIT=%ERRORLEVEL%"
popd
if "%ANALYTICS_EXIT%"=="0" exit /b 0
echo.
echo Analytics konnte nicht gestartet werden. Hinweise stehen oben.
echo Weitere Hilfe: README.md und docs\ENTWICKLUNG.md
pause
exit /b %ANALYTICS_EXIT%

:mount_failed
echo Der Projektordner oder die Netzwerkfreigabe konnte nicht geoeffnet werden.
pause
exit /b 1
