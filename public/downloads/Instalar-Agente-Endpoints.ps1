#Requires -Version 5.1
<#
  Instalador de un paso del agente ITSM Endpoints.
  Uso (PowerShell como administrador o doble clic con el .cmd acompañante):
    .\Instalar-Agente-Endpoints.ps1 -EnrollToken <token-de-un-uso>
  El token se genera en ITSM > Endpoints > Reglas > Generar token (uno por equipo).
  Hace: descarga el ZIP oficial, verifica SHA-256, extrae, instala y envía el primer reporte.
#>
param(
  [string]$EnrollToken = '',
  [string]$ItsmUrl = 'https://oveqaxavcsskanbsrrzx.supabase.co',
  [string]$AppBase = 'https://sistemas.grupohorizonte.mx'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# Auto-elevar si no es administrador
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Write-Host 'Se requieren permisos de administrador: reintentando con elevación...'
  $argList = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  if ($EnrollToken) { $argList += " -EnrollToken $EnrollToken" }
  Start-Process powershell -Verb RunAs -ArgumentList $argList -Wait
  exit $LASTEXITCODE
}

# Pedir token si no se pasó como parámetro (sin corchetes < >)
if (-not $EnrollToken) {
  $EnrollToken = (Read-Host 'Token de enrolamiento (ITSM > Endpoints > Reglas > Generar token)').Trim().Trim('<', '>')
}
$EnrollToken = $EnrollToken.Trim().Trim('<', '>')
if (-not $EnrollToken) { Write-Error 'Token vacío. Genera uno en ITSM > Endpoints > Reglas.'; exit 1 }

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$zipPath = Join-Path $env:TEMP 'endpoint-agent.zip'
$extractPath = Join-Path $env:TEMP 'epagent'

Write-Host '[1/4] Descargando agente...'
Invoke-WebRequest -Uri "$AppBase/downloads/endpoint-agent-v1.0.0.zip" -OutFile $zipPath

Write-Host '[2/4] Verificando integridad (SHA-256)...'
# Descargar el .sha256 a archivo: en PS 5.1 el .Content en memoria puede llegar como bytes.
$shaPath = Join-Path $env:TEMP 'endpoint-agent-v1.0.0.sha256'
Invoke-WebRequest -Uri "$AppBase/downloads/endpoint-agent-v1.0.0.sha256" -OutFile $shaPath
$expected = ((Get-Content $shaPath -Raw).Trim() -split '\s+')[0].ToLower()
$actual = (Get-FileHash $zipPath -Algorithm SHA256).Hash.ToLower()
if ($actual -ne $expected) { Write-Error "SHA-256 no coincide (esperado $expected, obtenido $actual). Descarga corrupta o manipulada."; exit 1 }
Write-Host 'SHA-256 verificado.'

Write-Host '[3/4] Instalando...'
if (Test-Path $extractPath) { Remove-Item $extractPath -Recurse -Force }
Expand-Archive -Path $zipPath -DestinationPath $extractPath -Force
$installScript = Join-Path $extractPath 'endpoint-agent\Install.ps1'
& $installScript -ItsmUrl $ItsmUrl -EnrollToken $EnrollToken
if ($LASTEXITCODE -ne 0) { Write-Error 'La instalación falló (ver mensajes anteriores).'; exit 1 }

Write-Host '[4/4] Enviando primer reporte...'
& powershell -NoProfile -ExecutionPolicy Bypass -File 'C:\Program Files\ITSMEndpointAgent\Invoke-EndpointReport.ps1' -SkipUpdates

Write-Host ''
Write-Host 'Listo. Verifica el equipo en ITSM > Endpoints > Inventario.'
Write-Host 'Diagnóstico adicional: .\Diagnose.ps1 (en la carpeta extraída) o ITSM > Endpoints.'
