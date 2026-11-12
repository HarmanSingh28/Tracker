# hindsight.ps1 - start/stop/status for the local Hindsight memory server.
#
# The server is a single long-lived process that:
#   * serves the REST API on http://127.0.0.1:8888
#   * serves the MCP endpoint on http://127.0.0.1:8888/mcp/<bank>/
#   * owns the embedded PostgreSQL (pg0) instance and the local embedding models
#
# OpenCode's `hindsight` MCP entry is a *remote* server pointing at that
# endpoint, so it only works while this process is up. Running the memory
# engine per MCP connection (the old stdio setup) took 12-30s to boot and
# raced other connections over the same pg0 data directory.
#
# Usage:  powershell -File C:\PROJECTS\scripts\hindsight.ps1 up|down|restart|status|logs
#
# `up` is idempotent and safe to call from anywhere: it also has to know when
# the server is merely *started* versus serving MCP, because "healthy" and
# "OpenCode can connect" are not the same thing (see Wait-HindsightReady).

param(
    [Parameter(Position = 0)]
    [ValidateSet('up', 'down', 'restart', 'status', 'logs')]
    [string]$Action = 'status',

    # Seconds to wait for a cold start. Embedded Postgres + the cross-encoder
    # plus a tail of 117 queued deletions measured ~90s on 2026-11-11, so the
    # old fixed 120s ceiling was too tight for a genuinely cold boot.
    [int]$TimeoutSeconds = 240
)

$ErrorActionPreference = 'Stop'

$Root      = Split-Path -Parent $PSScriptRoot
$PythonExe = 'C:\Users\harma\AppData\Local\Programs\Python\Python311\Scripts\hindsight-api.exe'
$HealthUrl = 'http://127.0.0.1:8888/health'
$McpUrl    = 'http://127.0.0.1:8888/mcp/global-memory/'
$OutLog    = Join-Path $Root 'hindsight-server.log'
$ErrLog    = Join-Path $Root 'hindsight-server.err.log'

function Get-HindsightProcess {
    Get-CimInstance Win32_Process -Filter "Name = 'hindsight-api.exe'" -ErrorAction SilentlyContinue
}

function Test-HindsightHealthy {
    try {
        $r = Invoke-WebRequest -UseBasicParsing $HealthUrl -TimeoutSec 3
        return ($r.StatusCode -eq 200)
    } catch {
        return $false
    }
}

# The MCP handshake is a stricter test than /health. /health answers as soon as
# FastAPI is up, but the MCP layer is mounted separately and is what OpenCode
# actually talks to. This sends a real `initialize` and requires a JSON-RPC
# result, so a green light here means the client will not get ECONNREFUSED.
function Test-HindsightMcp {
    $body = '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"hindsight.ps1","version":"1"}}}'
    try {
        $r = Invoke-WebRequest -UseBasicParsing -Uri $McpUrl -Method POST `
            -Headers @{ 'Accept' = 'application/json, text/event-stream'; 'Content-Type' = 'application/json' } `
            -Body $body -TimeoutSec 5
        return ($r.StatusCode -eq 200 -and $r.Content -match '"result"')
    } catch {
        return $false
    }
}

function Wait-HindsightReady {
    param([int]$Seconds = 240)
    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-HindsightMcp) { return $true }
        # Bail out early if the process died instead of waiting the full window.
        if (-not (Get-HindsightProcess)) { return $false }
        Start-Sleep -Seconds 2
    }
    return $false
}

function Start-Hindsight {
    $existing = Get-HindsightProcess

    if ($existing) {
        # Already running: do not start a second instance (two engines over one
        # pg0 data directory is what caused the original timeouts). Just make
        # sure it is actually serving MCP before reporting success.
        Write-Host "hindsight-api already running (pid $((($existing | ForEach-Object { $_.ProcessId }) -join ','))); checking readiness..." -ForegroundColor Yellow
        if (Wait-HindsightReady -Seconds $TimeoutSeconds) {
            Write-Host "hindsight ready: $McpUrl" -ForegroundColor Green
            return
        }
        Write-Host 'hindsight-api is running but not serving MCP. Restarting it...' -ForegroundColor Yellow
        Stop-Hindsight
    }

    # .env is loaded from the process working directory, and the ASCII banner
    # needs a UTF-8 stdout or it dies with UnicodeEncodeError on Windows.
    $env:PYTHONIOENCODING = 'utf-8'
    $env:PYTHONUTF8 = '1'
    Start-Process -FilePath $PythonExe `
        -WorkingDirectory $Root `
        -RedirectStandardOutput $OutLog `
        -RedirectStandardError $ErrLog `
        -WindowStyle Hidden
    Write-Host 'Starting hindsight-api (embedded Postgres + models, ~30-90s)...' -ForegroundColor Cyan

    if (Wait-HindsightReady -Seconds $TimeoutSeconds) {
        Write-Host "hindsight ready: $McpUrl" -ForegroundColor Green
        return
    }
    Write-Host "hindsight did not become healthy within ${TimeoutSeconds}s. Last errors:" -ForegroundColor Red
    Get-Content $ErrLog -Tail 20 -ErrorAction SilentlyContinue
    exit 1
}

function Stop-Hindsight {
    $procs = Get-HindsightProcess
    if (-not $procs) {
        Write-Host 'hindsight-api is not running.' -ForegroundColor Yellow
        return
    }
    foreach ($p in $procs) {
        Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
    }
    # Wait for the port to actually free up; 3s was not always enough and the
    # next start then raced the old listener.
    for ($i = 0; $i -lt 20; $i++) {
        if (-not (Get-HindsightProcess) -and -not (Test-HindsightHealthy)) { break }
        Start-Sleep -Milliseconds 500
    }
    Write-Host 'hindsight-api stopped.' -ForegroundColor Green
}

switch ($Action) {
    'up' {
        Start-Hindsight
    }
    'down'   { Stop-Hindsight }
    'restart' { Stop-Hindsight; Start-Hindsight }
    'status' {
        $procs = Get-HindsightProcess
        if (-not $procs) {
            Write-Host 'hindsight-api: stopped' -ForegroundColor Red
            exit 1
        }
        $pids = ($procs | ForEach-Object { $_.ProcessId }) -join ','
        if (-not (Test-HindsightHealthy)) {
            Write-Host "hindsight-api: running (pid $pids) but NOT healthy" -ForegroundColor Red
            exit 1
        }
        if (Test-HindsightMcp) {
            Write-Host "hindsight-api: running (pid $pids), MCP ready at $McpUrl" -ForegroundColor Green
        } else {
            Write-Host "hindsight-api: running (pid $pids), HTTP healthy but MCP NOT answering" -ForegroundColor Red
            exit 1
        }
    }
    'logs' {
        Get-Content $OutLog -Tail 40 -ErrorAction SilentlyContinue
        Write-Host '--- stderr ---' -ForegroundColor DarkGray
        Get-Content $ErrLog -Tail 40 -ErrorAction SilentlyContinue
    }
}
