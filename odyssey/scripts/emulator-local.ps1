# emulator-local.ps1 -- make the Android emulator run LOCAL odyssey code.
#
#   powershell -File scripts\emulator-local.ps1 [-NoLaunch] [-Build]
#
# Why: MainActivity loads the deployed website by default, so emulator tests
# would exercise production code, not the working tree. This script pins the
# app to http://localhost:3100/ (forwarded to the host machine's local
# production server) so every emulator session tests the code in this repo.
# Publishing stays a separate step: push + deploy, then clear the pin
# (see the revert note at the end).
#
# Idempotent: safe to re-run. It starts the emulator (Pixel_8, detached)
# only when none is running, starts the local server only when port 3100 is
# free, re-applies the adb forward, and sets the app address only when
# missing. Port 3000 is never touched (see dev-server.ps1).
param(
  [switch]$NoLaunch,
  [switch]$Build
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$adb = Join-Path $sdk 'platform-tools\adb.exe'
$emu = Join-Path $sdk 'emulator\emulator.exe'
$port = 3100
$url = 'http://localhost:3100/'
if (-not (Test-Path $adb)) { Write-Output "adb not found at $adb"; exit 1 }

function Test-Listening([int]$p) {
  [bool](Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue)
}

# 1. Local server on 3100 (production build of the working tree).
if (Test-Listening $port) {
  Write-Output "local server already listening on $port"
} else {
  if ($Build -or -not (Test-Path (Join-Path $root '.next'))) {
    Write-Output 'building production bundle (npm run build)...'
    Push-Location $root
    npm run build 2>&1 | Select-Object -Last 3
    Pop-Location
  }
  & (Join-Path $PSScriptRoot 'dev-server.ps1') up | Write-Output
}

# 2. Emulator: start Pixel_8 detached when none is running, then wait for boot.
# adb writes progress to stderr ("daemon starting"); under Stop that aborts
# the script in PowerShell 5.1, so relax it for the adb section (the explicit
# boot check below still fails the script when the emulator never comes up).
$ErrorActionPreference = 'Continue'
$device = & $adb devices 2>$null | Select-String 'emulator-.*device$' | Select-Object -First 1
if (-not $device) {
  if (-not (Test-Path $emu)) { Write-Output "emulator not found at $emu"; exit 1 }
  Write-Output 'no emulator running - starting Pixel_8 (detached)...'
  Start-Process -FilePath $emu -ArgumentList '-avd', 'Pixel_8', '-no-snapshot-load' `
    -WorkingDirectory (Split-Path $emu) | Out-Null
}
& $adb wait-for-device | Out-Null
$booted = $false
for ($i = 0; $i -lt 60; $i++) {
  $b = (& $adb shell getprop sys.boot_completed 2>$null)
  if ($b -and $b.Trim() -eq '1') { $booted = $true; break }
  Start-Sleep -Seconds 3
}
if (-not $booted) { Write-Output 'emulator did not finish booting'; exit 1 }
Write-Output 'emulator booted'

# 3. Forward device localhost:3100 to the host server (lost on every reboot).
& $adb reverse "tcp:$port" "tcp:$port" | Out-Null
Write-Output "adb reverse tcp:$port active"

# 4. Pin the app address (persisted in its prefs; survives icon launches).
$count = 0
try {
  $count = [int](& $adb shell run-as com.odyssey.tracker grep -c live_vercel_url shared_prefs/odyssey_prefs.xml 2>$null)
} catch { $count = 0 }
if ($count -ge 1) {
  Write-Output 'app address already pinned to local'
} else {
  Write-Output 'pinning app address to local...'
  $tmp = Join-Path $env:TEMP 'opencode\ody_prefs_pull.xml'
  New-Item -ItemType Directory -Force (Split-Path $tmp) | Out-Null
  cmd.exe /c "`"$adb`" exec-out run-as com.odyssey.tracker cat shared_prefs/odyssey_prefs.xml > `"$tmp`""
  $content = ''
  if ((Test-Path $tmp) -and (Get-Item $tmp).Length -ge 20) {
    $content = [IO.File]::ReadAllText($tmp)
  }
  if ($content -match '</map>') {
    $content = $content.Replace('</map>', "    <string name=`"live_vercel_url`">$url</string>`n</map>")
  } else {
    # Prefs file missing/empty (already lost): start from a minimal valid map.
    $content = "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>`n<map>`n    <string name=`"live_vercel_url`">$url</string>`n</map>`n"
    Write-Output 'WARNING: existing prefs were empty; starting from a minimal prefs file'
  }
  [IO.File]::WriteAllText($tmp, $content)
  & $adb push $tmp /data/local/tmp/ody_prefs.xml | Out-Null
  & $adb shell chmod 644 /data/local/tmp/ody_prefs.xml
  # Verify the app user can read the source BEFORE truncating the live prefs.
  $probe = & $adb shell run-as com.odyssey.tracker head -c 10 /data/local/tmp/ody_prefs.xml 2>$null
  if (-not $probe) { Write-Output 'ABORT: cannot read staged prefs as app user; live prefs untouched'; exit 1 }
  & $adb shell run-as com.odyssey.tracker sh -c 'cp shared_prefs/odyssey_prefs.xml /data/local/tmp/ody_prefs_backup.xml; cat /data/local/tmp/ody_prefs.xml > shared_prefs/odyssey_prefs.xml'
  $check = [int](& $adb shell run-as com.odyssey.tracker grep -c live_vercel_url shared_prefs/odyssey_prefs.xml 2>$null)
  if ($check -lt 1) { Write-Output 'ABORT: pin did not stick (backup at /data/local/tmp/ody_prefs_backup.xml)'; exit 1 }
  Write-Output 'app address pinned'
}

# 5. Install the latest local APK when present (data preserved).
$apk = Join-Path $root 'public\downloads\odyssey-latest.apk'
if (Test-Path $apk) {
  Write-Output 'installing latest local APK...'
  & $adb install -r $apk | Out-Null
}

# 6. (Re)launch so the pinned address takes effect.
if (-not $NoLaunch) {
  & $adb shell am force-stop com.odyssey.tracker
  & $adb shell am start -n com.odyssey.tracker/.MainActivity | Out-Null
  Write-Output 'app launched (local code)'
}
Write-Output "DONE: emulator is on local code ($url). Server left running on $port for testing."
Write-Output 'Revert to live site: dev-server.ps1 down; adb reverse --remove tcp:3100; delete live_vercel_url from odyssey_prefs.xml.'
