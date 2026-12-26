<#
  Mission Control 5S v1.0.1 - Portable Double-Click Launcher (Windows x64)
  Auto-detects Node.js (or guides a clean 1-step portable bootstrap) and opens http://localhost:3081.
#>
param(
  [int]$Port = 3081
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AppDir = Join-Path $RootDir "app"
$ServerJs = Join-Path $AppDir "server.js"
$LocalNodeExe = Join-Path $RootDir "node\node.exe"
$Url = "http://localhost:$Port"

if (-not (Test-Path $ServerJs)) {
  throw "Built standalone server not found at $ServerJs. Make sure you extracted the full zip archive."
}

function Find-NodeExe {
  if (Test-Path $LocalNodeExe) { return $LocalNodeExe }
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

$NodeExe = Find-NodeExe
if (-not $NodeExe) {
  Write-Host ""
  Write-Host "Node.js 20+ was not found on this PC." -ForegroundColor Yellow
  Write-Host "Option 1 (Fastest): Press Enter or type Y to download official portable Node.js v22 LTS into .\node\ (no admin required)." -ForegroundColor Cyan
  Write-Host "Option 2: Install Node.js LTS from https://nodejs.org and re-run Start-Mission-Control-5S.bat." -ForegroundColor Gray
  $choice = Read-Host "Download portable Node.js v22 LTS into this folder now? [Y/n]"
  if ([string]::IsNullOrWhiteSpace($choice) -or ($choice.Trim() -in @("Y", "y", "Yes", "yes"))) {
    $NodeVer = "v22.14.0"
    $NodeZipUrl = "https://nodejs.org/dist/$NodeVer/node-$NodeVer-win-x64.zip"
    $TempZip = Join-Path $env:TEMP "node-$NodeVer-win-x64.zip"
    $TempExtract = Join-Path $env:TEMP "node-$NodeVer-extract"
    Write-Host "Downloading $NodeZipUrl ..." -ForegroundColor Cyan
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri $NodeZipUrl -OutFile $TempZip -UseBasicParsing
    if (Test-Path $TempExtract) { Remove-Item $TempExtract -Recurse -Force }
    Expand-Archive -Path $TempZip -DestinationPath $TempExtract -Force
    $ExtractedDir = Join-Path $TempExtract "node-$NodeVer-win-x64"
    New-Item -ItemType Directory -Path (Join-Path $RootDir "node") -Force | Out-Null
    Copy-Item -Path (Join-Path $ExtractedDir "*") -Destination (Join-Path $RootDir "node") -Recurse -Force
    Remove-Item $TempZip -Force -ErrorAction SilentlyContinue
    Remove-Item $TempExtract -Recurse -Force -ErrorAction SilentlyContinue
    $NodeExe = Find-NodeExe
  }
  if (-not $NodeExe) {
    Write-Host "Please install Node.js 20+ from https://nodejs.org and run Start-Mission-Control-5S.bat again." -ForegroundColor Yellow
    exit 1
  }
}

Write-Host ""
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  Mission Control 5S v1.0.1 - Starting on $Url" -ForegroundColor Cyan
Write-Host "  Press Ctrl+C in this window to stop the server." -ForegroundColor Gray
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host ""

$env:PORT = "$Port"
$env:HOSTNAME = "127.0.0.1"
$env:NODE_ENV = "production"

# Open browser once the local server responds
Start-Job -ScriptBlock {
  param($TargetUrl)
  for ($i = 0; $i -lt 40; $i++) {
    try {
      $r = Invoke-WebRequest -Uri "$TargetUrl/deck/bridge" -UseBasicParsing -TimeoutSec 2
      if ($r.StatusCode -eq 200) {
        Start-Process $TargetUrl
        break
      }
    } catch {}
    Start-Sleep -Milliseconds 500
  }
} -ArgumentList $Url | Out-Null

Push-Location $AppDir
try {
  & $NodeExe "server.js"
} finally {
  Pop-Location
}
