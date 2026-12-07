#Requires -Version 5.1
param()
$dir = Join-Path $env:ProgramFiles 'ITSMEndpointAgent'
Write-Host "== ITSM Endpoint Diagnose =="
Write-Host "Directorio: $dir -> $(Test-Path $dir)"
Write-Host "Config: $(Test-Path (Join-Path $dir 'agent-config.json'))"
Write-Host "Tareas:"
foreach ($tn in @('ITSM Endpoint Report', 'ITSM Endpoint UpdateScan')) {
  $t = Get-ScheduledTask -TaskName $tn -ErrorAction SilentlyContinue
  if ($t) { Write-Host "  [OK] $tn -> Estado: $($t.State)" }
  else { Write-Host "  [FALTA] $tn no existe" }
}
Write-Host "Conectividad (443):"
Test-NetConnection -ComputerName ([uri]$((Get-Content (Join-Path $dir 'agent-config.json') -Raw | ConvertFrom-Json).itsm_url)).Host -Port 443 | Select-Object TcpTestSucceeded, RemoteAddress
Write-Host "Último log:"
Get-Content (Join-Path $env:ProgramData 'ITSMEndpointAgent\logs\agent.log') -Tail 10 -ErrorAction SilentlyContinue
