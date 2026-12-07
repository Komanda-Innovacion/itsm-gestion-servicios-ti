function Get-PendingUpdates {
  param([switch]$Full)
  # Windows Update Agent API (COM). Funciona en Win10/11 y Server 2016+.
  # Frecuencia: el Task Scheduler lo llama 1x/día; no abusar (operación costosa).
  $results = @()
  try {
    $session = New-Object -ComObject Microsoft.Update.Session
    $searcher = $session.CreateUpdateSearcher()
    $searcher.Online = $true
    $found = $searcher.Search("IsInstalled=0 and IsHidden=0")
    foreach ($u in $found.Updates) {
      $kbs = @()
      foreach ($id in $u.KBArticleIDs) { $kbs += "KB$id" }
      $results += @{
        kb = if ($kbs.Count) { $kbs -join ',' } else { $null }
        update_id = $u.Identity.UpdateID
        title = $u.Title
        description = ($u.Description | Out-String).Substring(0, [Math]::Min(1500, ($u.Description | Out-String).Length))
        classification = $u.Categories | Select-Object -First 1 -ExpandProperty Name
        severity = $u.MsrcSeverity
        install_state = 'pending'
        reboot_required = [bool]$u.RebootRequired
      }
    }
  } catch {
    throw "Windows Update search falló: $($_.Exception.Message)"
  }
  return $results
}
