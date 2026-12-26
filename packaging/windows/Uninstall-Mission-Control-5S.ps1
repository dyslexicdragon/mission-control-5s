<#
  Mission Control 5S v1.0.2 - Clean Uninstaller
  Removes %LOCALAPPDATA%\MissionControl5S and Desktop / Start Menu shortcuts.
#>
param(
  [switch]$Quiet
)

$ErrorActionPreference = "Stop"
$InstallDir = Join-Path $env:LOCALAPPDATA "MissionControl5S"
$DesktopShortcut = Join-Path ([Environment]::GetFolderPath("Desktop")) "Mission Control 5S.lnk"
$StartMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Mission Control 5S"

Write-Host "Mission Control 5S v1.0.2 - Uninstaller" -ForegroundColor Cyan

if (-not $Quiet) {
  $confirm = Read-Host "Remove Mission Control 5S from $InstallDir and delete shortcuts? (Y/N)"
  if ($confirm -notin @("Y", "y", "Yes", "yes")) {
    Write-Host "Uninstall cancelled."
    exit 0
  }
}

# Stop any Node process running from this install directory
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine -like "*$InstallDir*" } |
  ForEach-Object {
    try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
  }

if (Test-Path $DesktopShortcut) { Remove-Item $DesktopShortcut -Force }
if (Test-Path $StartMenuDir) { Remove-Item $StartMenuDir -Recurse -Force }
if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }

Write-Host "Mission Control 5S has been cleanly uninstalled." -ForegroundColor Green
