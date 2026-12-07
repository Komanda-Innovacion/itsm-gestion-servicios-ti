#Requires -Version 5.1
#Requires -RunAsAdministrator
<#
  Instalación del agente ITSM (manual, sin dominio requerido).
  Uso: .\Install.ps1 -ItsmUrl https://xxx.supabase.co -EnrollToken <token-de-un-uso>
#>
param([Parameter(Mandatory)][string]$ItsmUrl, [string]$EnrollToken = '')
Set-StrictMode -Version Latest; $ErrorActionPreference = 'Stop'

$InstallDir = Join-Path $env:ProgramFiles 'ITSMEndpointAgent'
New-Item -ItemType Directory -Force -Path $InstallDir, (Join-Path $InstallDir 'modules') | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'Invoke-EndpointReport.ps1') $InstallDir -Force
Copy-Item (Join-Path $PSScriptRoot 'modules\*') (Join-Path $InstallDir 'modules') -Force

# Identidad estable del agente
$agentIdPath = Join-Path $InstallDir 'agent-id.txt'
if (-not (Test-Path $agentIdPath)) { [guid]::NewGuid().ToString() | Out-File $agentIdPath -Encoding ascii }
$agentId = (Get-Content $agentIdPath -Raw).Trim()

# Modo reparación: solo si NO se pasó token explícito. Si el usuario pasa -EnrollToken,
# fuerza el re-enrolamiento (refresca un secreto desincronizado) aunque exista configuración.
$configPath = Join-Path $InstallDir 'agent-config.json'
$repairMode = $false
if (-not $EnrollToken -and (Test-Path $configPath)) {
  try {
    $existing = Get-Content $configPath -Raw | ConvertFrom-Json
    if ($existing.device_id -and $existing.device_secret) { $repairMode = $true }
  } catch { }
}

if ($repairMode) {
  Write-Host 'Configuración existente detectada: modo reparación (no se consume token).'
} else {
  if (-not $EnrollToken) {
    Write-Error 'Primera instalación: -EnrollToken es obligatorio (token de un uso de ITSM > Endpoints > Reglas).'
    exit 1
  }

# Registro seguro: enroll token -> device_id + device_secret (el secreto NUNCA va en logs)
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$cs = Get-CimInstance Win32_ComputerSystem
try {
  $resp = Invoke-RestMethod -Uri ($ItsmUrl.TrimEnd('/') + '/functions/v1/endpoint-enroll') -Method Post `
    -ContentType 'application/json' -Body (@{
      enroll_token = $EnrollToken; agent_id = $agentId; hostname = $env:COMPUTERNAME
      manufacturer = $cs.Manufacturer; model = $cs.Model
    } | ConvertTo-Json)
} catch {
  $body = ''
  try {
    $sr = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
    $body = $sr.ReadToEnd()
  } catch { }
  Write-Error "Enrolamiento falló (HTTP 401/400): $body"
  Write-Error "Verifica: 1) el token se generó en ITSM > Endpoints > Reglas (un token por equipo, un solo uso, vence en 7 días); 2) no pegaste el texto literal <TOKEN-DE-UN-USO>."
  exit 1
}
$cfgPath = Join-Path $InstallDir 'agent-config.json'
if (Test-Path $cfgPath) {
  # La ACL restrictiva de una instalación previa (solo lectura) impide sobrescribir:
  # restablecer la herencia primero. Si falla, no hay permisos de administrador.
  icacls "$cfgPath" /reset | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Error 'No se pudo actualizar la configuración. Ejecuta PowerShell como administrador.'
    exit 1
  }
}
@{
  itsm_url = $ItsmUrl; device_id = $resp.endpoint_id; device_secret = $resp.device_secret
} | ConvertTo-Json | Out-File $cfgPath -Encoding utf8 -Force
# ACL: solo SYSTEM (S-1-5-18) + Administradores (S-1-5-32-544) pueden leer el secreto.
# Se usan SIDs para que funcione en Windows en español e inglés.
icacls "$cfgPath" /inheritance:r /grant:r "*S-1-5-18:(R)" "*S-1-5-32-544:(R)" | Out-Null
} # fin primera instalación (enroll)

# Autoverificación: el secreto recién guardado debe autenticar (detecta desincronización)
if (-not $repairMode) {
  try {
    $cfgTest = Get-Content (Join-Path $InstallDir 'agent-config.json') -Raw | ConvertFrom-Json
    Invoke-RestMethod -Uri ($cfgTest.itsm_url.TrimEnd('/') + '/functions/v1/endpoint-config') -Method Get `
      -Headers @{ 'x-device-id' = $cfgTest.device_id; 'x-device-secret' = $cfgTest.device_secret } -TimeoutSec 30 | Out-Null
    Write-Host 'Credencial verificada con el servidor.'
  } catch {
    Write-Error 'El secreto guardado no autentica contra el servidor. Genera un token nuevo y reinstala con -EnrollToken.'
    exit 1
  }
}

# Tareas programadas: reporte c/4h + scan WU diario (evita detección excesiva).
# Se usa Register-ScheduledTask (no schtasks) porque maneja correctamente rutas con espacios.
$ps = Join-Path $InstallDir 'Invoke-EndpointReport.ps1'
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 5)

$reportAction = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$ps`""
$reportTrigger = New-ScheduledTaskTrigger -At (Get-Date).AddMinutes(5) -Once `
  -RepetitionInterval (New-TimeSpan -Hours 4)
# Nota: sin -RepetitionDuration la repetición es indefinida ([TimeSpan]::MaxValue
# genera P99999999DT... y el Programador lo rechaza con 0x80041318).
Register-ScheduledTask -TaskName 'ITSM Endpoint Report' -Action $reportAction `
  -Trigger $reportTrigger -Principal $principal -Settings $settings -Force | Out-Null

$scanAction = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$ps`" -Full"
$scanTrigger = New-ScheduledTaskTrigger -Daily -At '03:00'
Register-ScheduledTask -TaskName 'ITSM Endpoint UpdateScan' -Action $scanAction `
  -Trigger $scanTrigger -Principal $principal -Settings $settings -Force | Out-Null

# Verificación: las tareas deben existir, si no, fallar (no fingir éxito)
foreach ($tn in @('ITSM Endpoint Report', 'ITSM Endpoint UpdateScan')) {
  if (-not (Get-ScheduledTask -TaskName $tn -ErrorAction SilentlyContinue)) {
    Write-Error "No se pudo crear la tarea programada '$tn'."
    exit 1
  }
}

Write-Host 'Instalado. Verifique con: .\Diagnose.ps1'
