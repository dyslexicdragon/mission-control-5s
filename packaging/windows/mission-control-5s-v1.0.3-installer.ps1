<#
  Mission Control 5S v1.0.3 - Minimal-Prompt Guided Installer (Windows x64)
  Publisher: Dyslexic Dragon (https://dyslexicdragon.com) | MIT License

  Installs into %LOCALAPPDATA%\MissionControl5S, creates Desktop & Start Menu
  shortcuts, includes Uninstall-Mission-Control-5S.ps1, and optionally launches.

  Single-file friendly: if the portable zip (or the uninstaller) is not next to
  this script, it is downloaded automatically from the v1.0.3 GitHub release.
#>
param(
  [string]$ZipPath = "",
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA "MissionControl5S"),
  [string]$SourceDir = "",
  [switch]$NoLaunch,
  [switch]$Quiet,
  [switch]$NoShortcut
)

$ErrorActionPreference = "Stop"
$Version = "v1.0.3"
$ZipName = "mission-control-5s-v1.0.3-portable-win64.zip"
$UninstallName = "Uninstall-Mission-Control-5S.ps1"
$ReleaseBase = "https://github.com/dyslexicdragon/mission-control-5s/releases/download/v1.0.3"

$ScriptDir = ""
if ($MyInvocation.MyCommand.Path) { $ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path }
if ([string]::IsNullOrWhiteSpace($ScriptDir)) { $ScriptDir = (Get-Location).Path }

# Folders to look in for files the user already downloaded.
$SearchDirs = @()
if (-not [string]::IsNullOrWhiteSpace($SourceDir)) { $SearchDirs += $SourceDir }
$SearchDirs += $ScriptDir
$SearchDirs = @($SearchDirs | Select-Object -Unique)

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Expand-ZipFile([string]$ZipPath, [string]$DestDir) {
  if (-not (Test-Path -LiteralPath $DestDir)) {
    New-Item -ItemType Directory -Path $DestDir -Force | Out-Null
  }
  $tar = Get-Command tar.exe -ErrorAction SilentlyContinue
  if ($tar) {
    & $tar.Source -xf $ZipPath -C $DestDir
    if ($LASTEXITCODE -ne 0) {
      throw "tar.exe failed to extract $ZipPath (exit code $LASTEXITCODE)."
    }
    return
  }
  Expand-Archive -LiteralPath $ZipPath -DestinationPath $DestDir -Force
}


function Find-LocalFile([string]$Name) {
  foreach ($dir in $SearchDirs) {
    $candidate = Join-Path $dir $Name
    if (Test-Path -LiteralPath $candidate) { return $candidate }
  }
  return $null
}

function Test-ZipFile([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return $false }
  if ((Get-Item -LiteralPath $Path).Length -lt 1000000) { return $false }
  try {
    $stream = [System.IO.File]::OpenRead($Path)
    try {
      $b0 = $stream.ReadByte()
      $b1 = $stream.ReadByte()
    } finally {
      $stream.Close()
    }
    return ($b0 -eq 0x50 -and $b1 -eq 0x4B)
  } catch {
    return $false
  }
}

function Get-ReleaseFile([string]$Name, [string]$Destination) {
  $uri = "$ReleaseBase/$Name"
  Write-Host "Downloading $Name from the $Version release..." -ForegroundColor Cyan
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $oldProgress = $ProgressPreference
  $ProgressPreference = "SilentlyContinue"
  try {
    Invoke-WebRequest -Uri $uri -OutFile $Destination -UseBasicParsing
  } finally {
    $ProgressPreference = $oldProgress
  }
  if (-not (Test-Path -LiteralPath $Destination) -or (Get-Item -LiteralPath $Destination).Length -lt 1) {
    throw "Download failed: $Name"
  }
}

Write-Host ""
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  Mission Control 5S v1.0.3 - Guided Installer" -ForegroundColor Cyan
Write-Host "  Dyslexic Dragon | MIT Open Source" -ForegroundColor DarkCyan
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host ""

$DownloadedZip = $false
if ([string]::IsNullOrWhiteSpace($ZipPath)) {
  $ZipPath = Find-LocalFile $ZipName
  if (-not $ZipPath) {
    $ZipPath = Join-Path $env:TEMP $ZipName
    try {
      Get-ReleaseFile $ZipName $ZipPath
    } catch {
      Write-Host "Could not download $ZipName." -ForegroundColor Red
      Write-Host "Check your internet connection, or download it manually from:" -ForegroundColor Yellow
      Write-Host "  $ReleaseBase/$ZipName" -ForegroundColor Yellow
      exit 1
    }
    $DownloadedZip = $true
  }
}

if (-not (Test-Path -LiteralPath $ZipPath)) {
  throw "Portable package not found: $ZipPath"
}
if (-not (Test-ZipFile $ZipPath)) {
  Write-Host "The portable package is incomplete or not a valid zip: $ZipPath" -ForegroundColor Red
  Write-Host "Delete it and run the installer again to download a fresh copy." -ForegroundColor Yellow
  exit 1
}
Write-Host ("Portable package ready: {0} ({1:N1} MB)" -f $ZipPath, ((Get-Item -LiteralPath $ZipPath).Length / 1MB)) -ForegroundColor Gray

# Uninstaller: use a local copy, otherwise download it; the zip also contains one.
$LocalUninstaller = Find-LocalFile $UninstallName
if (-not $LocalUninstaller) {
  $TempUninstaller = Join-Path $env:TEMP $UninstallName
  try {
    Get-ReleaseFile $UninstallName $TempUninstaller
    $LocalUninstaller = $TempUninstaller
  } catch {
    Write-Host "Could not download $UninstallName separately; using the copy inside the portable package." -ForegroundColor Yellow
    $LocalUninstaller = $null
  }
}

Write-Host "Install folder: $InstallDir" -ForegroundColor Gray
if (-not $Quiet) {
  $go = Read-Host "Press Enter to install (or type N to cancel)"
  if ($go -in @("N", "n", "No", "no")) {
    Write-Host "Installation cancelled."
    exit 0
  }
}

# Stop any prior instance running from InstallDir
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine -like "*$InstallDir*" } |
  ForEach-Object {
    try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
  }

$PreservedNode = $null
if (Test-Path -LiteralPath $InstallDir) {
  Write-Host "Updating existing installation..." -ForegroundColor Yellow
  $ExistingNode = Join-Path $InstallDir "node"
  if (Test-Path -LiteralPath $ExistingNode) {
    $PreservedNode = Join-Path $env:TEMP ("MissionControl5S-node-" + [guid]::NewGuid().ToString())
    Move-Item -LiteralPath $ExistingNode -Destination $PreservedNode
    Write-Host "Keeping the existing portable Node.js folder." -ForegroundColor Gray
  }
  Remove-Item -LiteralPath $InstallDir -Recurse -Force
}

New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
Write-Host "Extracting Mission Control 5S v1.0.3..." -ForegroundColor Cyan
try {
  Expand-ZipFile -ZipPath $ZipPath -DestDir $InstallDir
} catch {
  if ($PreservedNode -and (Test-Path -LiteralPath $PreservedNode)) {
    New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
    Move-Item -LiteralPath $PreservedNode -Destination (Join-Path $InstallDir "node") -Force
  }
  throw
}

if ($PreservedNode -and (Test-Path -LiteralPath $PreservedNode)) {
  $NodeDest = Join-Path $InstallDir "node"
  if (Test-Path -LiteralPath $NodeDest) {
    Remove-Item -LiteralPath $NodeDest -Recurse -Force
  }
  Move-Item -LiteralPath $PreservedNode -Destination $NodeDest
}

if (-not (Test-Path -LiteralPath (Join-Path $InstallDir "Start-Mission-Control-5S.bat"))) {
  throw "Extraction did not produce Start-Mission-Control-5S.bat in $InstallDir."
}

$NextJs = Join-Path $InstallDir "app\node_modules\next\dist\server\next.js"
if (-not (Test-Path -LiteralPath $NextJs)) {
  throw "Extraction is incomplete: missing $NextJs. Delete $InstallDir and run the installer again."
}

if ($LocalUninstaller -and (Test-Path -LiteralPath $LocalUninstaller)) {
  Copy-Item -LiteralPath $LocalUninstaller -Destination (Join-Path $InstallDir $UninstallName) -Force
}

if ($DownloadedZip) {
  Remove-Item -LiteralPath $ZipPath -Force -ErrorAction SilentlyContinue
}

if (-not $NoShortcut) {
  # Create Desktop & Start Menu shortcuts
  $WshShell = New-Object -ComObject WScript.Shell
  $LauncherBat = Join-Path $InstallDir "Start-Mission-Control-5S.bat"
  $IconPath = Join-Path $InstallDir "app\public\favicon.ico"

  $DesktopShortcutPath = Join-Path ([Environment]::GetFolderPath("Desktop")) "Mission Control 5S.lnk"
  $sc1 = $WshShell.CreateShortcut($DesktopShortcutPath)
  $sc1.TargetPath = $LauncherBat
  $sc1.WorkingDirectory = $InstallDir
  $sc1.Description = "Launch Mission Control 5S v1.0.3 (http://localhost:3081)"
  if (Test-Path -LiteralPath $IconPath) { $sc1.IconLocation = $IconPath }
  $sc1.Save()

  $StartMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Mission Control 5S"
  New-Item -ItemType Directory -Path $StartMenuDir -Force | Out-Null
  $StartShortcutPath = Join-Path $StartMenuDir "Mission Control 5S.lnk"
  $sc2 = $WshShell.CreateShortcut($StartShortcutPath)
  $sc2.TargetPath = $LauncherBat
  $sc2.WorkingDirectory = $InstallDir
  $sc2.Description = "Launch Mission Control 5S v1.0.3 (http://localhost:3081)"
  if (Test-Path -LiteralPath $IconPath) { $sc2.IconLocation = $IconPath }
  $sc2.Save()

} else {
  Write-Host "Skipping Desktop and Start Menu shortcuts (-NoShortcut)." -ForegroundColor Gray
}

Write-Host ""
Write-Host "Installed cleanly to: $InstallDir" -ForegroundColor Green
if (-not $NoShortcut) {
  Write-Host "Shortcuts created on Desktop and Start Menu." -ForegroundColor Green
}
Write-Host "Uninstall anytime via: $InstallDir\$UninstallName" -ForegroundColor Gray

if (-not $NoLaunch) {
  $launchNow = $true
  if (-not $Quiet) {
    $ans = Read-Host "Launch Mission Control 5S now? (Y/n)"
    if ($ans -in @("N", "n", "No", "no")) { $launchNow = $false }
  }
  if ($launchNow) {
    Start-Process -FilePath $LauncherBat -WorkingDirectory $InstallDir
  }
}
