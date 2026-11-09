# dev-server.ps1 -- the ONLY way agents start or stop the odyssey production
# server. Replaces the start/verify/kill prose that used to live in AGENTS.md
# and context.md section 7. ASCII ONLY (PowerShell 5.1 reads BOM-less ps1 as ANSI).
#
#   powershell -File scripts\dev-server.ps1 up [-Port 3100]   # start + assert Ready
#   powershell -File scripts\dev-server.ps1 down              # kill 3000/3001/3100 by port PID
#   powershell -File scripts\dev-server.ps1 status            # report listeners
param(
  [Parameter(Position = 0)][string]$Command = 'status',
  [int]$Port = 3100
)
$ErrorActionPreference = 'Stop'
$allPorts = @(3000, 3001, 3100)

function Get-Listeners([int]$p) {
  Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue
}

switch ($Command) {
  'up' {
    if (Get-Listeners $Port) { Write-Output "PORT $Port ALREADY LISTENING - not starting a second server"; exit 1 }
    Start-Process npx.cmd -ArgumentList 'next', 'start', '-p', "$Port" `
      -WindowStyle Hidden -WorkingDirectory (Split-Path -Parent $PSScriptRoot) `
      -RedirectStandardOutput "$env:TEMP\opencode\server.log" `
      -RedirectStandardError  "$env:TEMP\opencode\server.err.log"
    Start-Sleep -Seconds 7
    if (Select-String -Path "$env:TEMP\opencode\server.log" -Pattern 'Ready' -Quiet) {
      Write-Output "server ready on $Port"
    } else {
      Write-Output "NOT READY"; Get-Content "$env:TEMP\opencode\server.err.log" | Select-Object -Last 5
      exit 1
    }
  }
  'down' {
    foreach ($p in $allPorts) {
      Get-Listeners $p | Select-Object -ExpandProperty OwningProcess -Unique |
        ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
    }
    Start-Sleep -Seconds 1
    $left = $allPorts | Where-Object { Get-Listeners $_ }
    if ($left) { Write-Output "PORT STILL OPEN: $($left -join ', ')"; exit 1 }
    Write-Output "server killed; ports $($allPorts -join ', ') free"
  }
  'status' {
    foreach ($p in $allPorts) {
      if (Get-Listeners $p) { Write-Output "$p LISTENING (pid $((Get-Listeners $p).OwningProcess | Select-Object -Unique))" }
      else { Write-Output "$p free" }
    }
  }
  default { Write-Output "usage: dev-server.ps1 up|down|status [-Port 3100]"; exit 1 }
}
