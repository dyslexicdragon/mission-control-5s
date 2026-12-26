@echo off
setlocal
title Mission Control 5S v1.0.2
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-Mission-Control-5S.ps1" %*
if errorlevel 1 (
  echo.
  echo Mission Control 5S stopped with an error.
  pause
)
