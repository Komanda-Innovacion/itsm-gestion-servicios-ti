#Requires -Version 5.1
#Requires -RunAsAdministrator
param()
Unregister-ScheduledTask -TaskName 'ITSM Endpoint Report' -Confirm:$false -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName 'ITSM Endpoint UpdateScan' -Confirm:$false -ErrorAction SilentlyContinue
Remove-Item (Join-Path $env:ProgramFiles 'ITSMEndpointAgent') -Recurse -Force -ErrorAction SilentlyContinue
Write-Host 'Agente desinstalado. Revocar el dispositivo en el ITSM: Endpoints > ficha > Revocar.'
