<#
  Mission Control 5S v1.0.3 - Portable Double-Click Launcher (Windows x64)
  Auto-detects Node.js (or guides a clean 1-step portable bootstrap) and opens http://localhost:3081.
#>
param(
  [int]$Port = 3081,
  [switch]$NoBrowser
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


function Test-PortListening([int]$CheckPort) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $async = $client.BeginConnect("127.0.0.1", $CheckPort, $null, $null)
    $signaled = $async.AsyncWaitHandle.WaitOne(800, $false)
    if (-not $signaled) { return $false }
    $client.EndConnect($async)
    return $client.Connected
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

function Test-MissionControlPage([int]$CheckPort) {
  try {
    $response = Invoke-WebRequest -Uri "http://127.0.0.1:$CheckPort/deck/bridge" -UseBasicParsing -TimeoutSec 3
    if ($response.StatusCode -eq 200) {
      $body = [string]$response.Content
      if ($body -like "*Mission Control*") { return $true }
    }
  } catch {}
  return $false
}

function Find-NodeExe {
  if (Test-Path $LocalNodeExe) { return $LocalNodeExe }
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

# If something is already listening on this port, do not start a second server.
if (Test-PortListening -CheckPort $Port) {
  if (Test-MissionControlPage -CheckPort $Port) {
    Write-Host "Mission Control 5S is already running at http://localhost:$Port - opening your browser..." -ForegroundColor Green
    if (-not $NoBrowser) {
      Start-Process $Url
    }
    exit 0
  }
  Write-Host "Port $Port is already in use by another app. Close that app or launch with: Start-Mission-Control-5S.ps1 -Port 3082" -ForegroundColor Yellow
  exit 1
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
    Expand-ZipFile -ZipPath $TempZip -DestDir $TempExtract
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
Write-Host "  Mission Control 5S v1.0.3 - Starting on $Url" -ForegroundColor Cyan
Write-Host "  Press Ctrl+C in this window to stop the server." -ForegroundColor Gray
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host ""

$env:PORT = "$Port"
$env:HOSTNAME = "127.0.0.1"
$env:NODE_ENV = "production"

$proc = $null
try {
  $proc = Start-Process -FilePath $NodeExe -ArgumentList "server.js" -WorkingDirectory $AppDir -NoNewWindow -PassThru
  $null = $proc.Handle
  $opened = $false
  $deadline = (Get-Date).AddSeconds(20)
  while ((Get-Date) -lt $deadline) {
    if ($proc.HasExited) { break }
    try {
      $r = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/deck/bridge" -UseBasicParsing -TimeoutSec 2
      if ($r.StatusCode -eq 200) {
        if (-not $NoBrowser) {
          Start-Process $Url
        }
        $opened = $true
        break
      }
    } catch {}
    Start-Sleep -Milliseconds 500
  }
  if ($proc.HasExited) {
    Write-Host "Mission Control 5S stopped before it was ready (exit code $($proc.ExitCode))." -ForegroundColor Red
    Write-Host "If port $Port is already in use, close the other app or launch with: Start-Mission-Control-5S.ps1 -Port 3082" -ForegroundColor Yellow
    exit 1
  }
  if (-not $opened) {
    Write-Host "The server did not respond within 20 seconds. Open $Url yourself if the browser did not open." -ForegroundColor Yellow
  }
  if (-not $proc.HasExited) {
    Wait-Process -Id $proc.Id
  }
} finally {
  if ($proc -and -not $proc.HasExited) {
    try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch {}
  }
}
