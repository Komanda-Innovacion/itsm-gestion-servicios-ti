#Requires -Version 5.1
<#
  ITSM Endpoint Agent v1.0.0 — solo lectura/monitoreo.
  Módulos: Inventory / Health / Updates (COM WU Agent API) / Transport (HTTPS + backoff).
  Sin dependencias externas. No recolecta contraseñas, tokens, ni archivos de usuario.
#>
param(
  [switch]$Full,
  [switch]$SkipUpdates,
  [string]$ConfigPath = (Join-Path $PSScriptRoot 'agent-config.json')
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$AgentVersion = '1.0.0'

function Write-AgentLog([string]$Msg) {
  $logDir = Join-Path $env:ProgramData 'ITSMEndpointAgent\logs'
  New-Item -ItemType Directory -Force -Path $logDir | Out-Null
  $log = Join-Path $logDir 'agent.log'
  "[$(Get-Date -Format o)] $Msg" | Out-File -FilePath $log -Append -Encoding utf8
  # Rotación simple: conserva últimos ~5 MB
  if ((Get-Item $log).Length -gt 5MB) {
    $lines = Get-Content $log -Tail 2000
    $lines | Out-File -FilePath $log -Encoding utf8
  }
}

# Mutex: evita múltiples instancias concurrentes (Global\ requiere admin; Local\ como respaldo)
$mutex = $null
foreach ($mutexName in @('Global\ITSMEndpointAgent', 'Local\ITSMEndpointAgent')) {
  try {
    $mutex = New-Object System.Threading.Mutex($false, $mutexName)
    if (-not $mutex.WaitOne(0)) { Write-AgentLog 'Otra instancia en curso; saliendo.'; exit 0 }
    break
  } catch {
    $mutex = $null
  }
}
try {
  . (Join-Path $PSScriptRoot 'modules\Inventory.ps1')
  . (Join-Path $PSScriptRoot 'modules\Health.ps1')
  . (Join-Path $PSScriptRoot 'modules\Updates.ps1')
  . (Join-Path $PSScriptRoot 'modules\Transport.ps1')

  $config = Get-Content $ConfigPath -Raw | ConvertFrom-Json
  Write-Host '[1/4] Recopilando inventario...'
  $inventory = Get-EndpointInventory
  Write-Host '[2/4] Evaluando estado operativo...'
  $health = Get-EndpointHealth
  if ($SkipUpdates) {
    Write-Host '[3/4] Escaneo de updates omitido (-SkipUpdates).'
    $updates = @()
  } else {
    Write-Host '[3/4] Buscando actualizaciones pendientes (puede tardar varios minutos la primera vez)...'
    # @() fuerza arreglo: si solo hay 1 update, PowerShell lo desempaqueta a objeto y
    # .Count contaría sus claves (7) en vez de elementos, rompiendo el JSON.
    $updates = @(Get-PendingUpdates -Full:$Full)
  }
  Write-Host "[4/4] Enviando reporte ($($updates.Count) updates)..."

  $payload = @{
    agent_version = $AgentVersion
    collected_at  = (Get-Date).ToUniversalTime().ToString('o')
    inventory     = $inventory
    state         = $health
    drives        = $inventory.drives
    updates       = $updates
  }

  Send-Report -Config $config -Payload $payload -AgentVersion $AgentVersion
  Write-AgentLog 'Reporte enviado correctamente.'
} catch {
  $msg = $_.Exception.Message
  Write-AgentLog "ERROR: $msg"
  try {
    $config = Get-Content $ConfigPath -Raw | ConvertFrom-Json
    Send-Report -Config $config -Payload @{ agent_version = $AgentVersion; agent_error = $msg.Substring(0, [Math]::Min(1500, $msg.Length)) } -AgentVersion $AgentVersion
  } catch { Write-AgentLog "No se pudo reportar el error: $($_.Exception.Message)" }
  exit 1
} finally {
  if ($mutex) { $mutex.ReleaseMutex() }
}
