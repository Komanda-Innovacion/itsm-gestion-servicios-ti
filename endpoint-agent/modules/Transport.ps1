function Send-Report {
  param($Config, $Payload, [string]$AgentVersion)
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $endpointId = $Config.device_id
  $secret = $Config.device_secret
  if (-not $endpointId -or -not $secret) { throw 'Agente no registrado. Ejecute Register-Endpoint.ps1 primero.' }
  $url = ($Config.itsm_url.TrimEnd('/') + '/functions/v1/endpoint-report')
  $json = ($Payload | ConvertTo-Json -Depth 8 -Compress)
  $delays = @(5, 30, 120, 600)  # espera progresiva
  $attempt = 0
  while ($true) {
    try {
      Invoke-RestMethod -Uri $url -Method Post -Body $json -ContentType 'application/json' `
        -Headers @{ 'x-device-id' = $endpointId; 'x-device-secret' = $secret } -TimeoutSec 60 | Out-Null
      return
    } catch {
      $status = $_.Exception.Response.StatusCode.value__
      if ($attempt -ge $delays.Count) { throw "Envío fallido tras reintentos (último HTTP $status): $($_.Exception.Message)" }
      # 401/403 no se recuperan reintentando: fallar rápido con mensaje claro
      if ($status -eq 401 -or $status -eq 403) {
        throw "Servidor rechazó la credencial (HTTP $status). Genera un token nuevo y reinstala con -EnrollToken."
      }
      $wait = $delays[$attempt]
      Write-Host "Envío falló (HTTP $status), reintentando en ${wait}s (intento $($attempt + 1)/4)..."
      Start-Sleep -Seconds $wait; $attempt++
    }
  }
}
