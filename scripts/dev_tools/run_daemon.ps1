<#
.SYNOPSIS
  Manages background dev servers (Vite, Bun, Node, Python) for autonomous agent operations.
.EXAMPLE
  .\scripts\dev_tools\run_daemon.ps1 -Command "bun run dev" -Port 5173
  .\scripts\dev_tools\run_daemon.ps1 -Port 5173 -Stop
#>
[CmdletBinding()]
param(
    [string]$Command = "bun run dev",
    [int]$Port = 5173,
    [string]$WorkingDir = (Get-Location).Path,
    [switch]$Stop,
    [switch]$Status
)

function Get-PortProcess {
    param([int]$p)
    try {
        $conn = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($conn) { return (Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue) }
    } catch {}
    return $null
}

if ($Stop) {
    $proc = Get-PortProcess $Port
    if ($proc) {
        Write-Host "Stopping process $($proc.ProcessName) (PID: $($proc.Id)) on port $Port..."
        Stop-Process -Id $proc.Id -Force
        Write-Host "Port $Port freed."
    } else {
        Write-Host "No process listening on port $Port."
    }
    exit 0
}

if ($Status) {
    $proc = Get-PortProcess $Port
    if ($proc) {
        Write-Host "Active: $($proc.ProcessName) (PID: $($proc.Id)) is listening on port $Port."
    } else {
        Write-Host "Port $Port is idle."
    }
    exit 0
}

# Check if port is already listening
$existing = Get-PortProcess $Port
if ($existing) {
    Write-Host "Process $($existing.ProcessName) (PID: $($existing.Id)) is already running on port $Port."
    exit 0
}

Write-Host "Starting background dev server: '$Command' in '$WorkingDir' on port $Port..."

$parts = $Command -split ' '
$exe = $parts[0]
$argList = if ($parts.Length -gt 1) { $parts[1..($parts.Length - 1)] } else { @() }

$proc = Start-Process -FilePath $exe -ArgumentList $argList -WorkingDirectory $WorkingDir -WindowStyle Hidden -PassThru

# Wait up to 25 seconds for the port to become active
$timeoutSec = 25
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$ready = $false

while ($sw.Elapsed.TotalSeconds -lt $timeoutSec) {
    Start-Sleep -Milliseconds 800
    if (Get-PortProcess $Port) {
        $ready = $true
        break
    }
    if ($proc.HasExited) {
        Write-Error "Dev server process exited prematurely with code $($proc.ExitCode)."
        exit 1
    }
}

if ($ready) {
    Write-Host "SUCCESS: Dev server is live on http://localhost:$Port (PID: $($proc.Id))."
} else {
    Write-Warning "Timed out waiting for port $Port to open. Process PID is $($proc.Id)."
}
