@echo off
setlocal
title Mission Control 5S v1.0.3 - 1-Click Installer
set "INSTALLER=%~dp0mission-control-5s-v1.0.3-installer.ps1"
if exist "%INSTALLER%" goto run

echo Downloading the Mission Control 5S v1.0.3 installer...
set "INSTALLER=%TEMP%\mission-control-5s-v1.0.3-installer.ps1"
if exist "%INSTALLER%" del /f /q "%INSTALLER%" >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; try { Invoke-WebRequest -Uri 'https://github.com/dyslexicdragon/mission-control-5s/releases/download/v1.0.3/mission-control-5s-v1.0.3-installer.ps1' -OutFile $env:INSTALLER -UseBasicParsing } catch { Write-Host $_.Exception.Message; exit 1 }"
if errorlevel 1 goto failed
if not exist "%INSTALLER%" goto failed

:run
powershell -NoProfile -ExecutionPolicy Bypass -File "%INSTALLER%" -SourceDir "%~dp0." %*
if errorlevel 1 goto error
goto end

:failed
echo.
echo Could not download the Mission Control 5S v1.0.3 installer.
echo Check your internet connection and double-click this file again.
pause
exit /b 1

:error
echo.
echo Installer exited with an error. Review the message above.
pause
exit /b 1

:end
endlocal
