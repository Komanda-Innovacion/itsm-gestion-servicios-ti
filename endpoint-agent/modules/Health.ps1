function Get-EndpointHealth {
  $os = Get-CimInstance Win32_OperatingSystem
  # Reinicio pendiente: claves fiables (CBS + WindowsUpdate + PendingFileRename)
  $reboot = $false
  try {
    $reboot = (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') -or
              (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') -or
              ((Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager' -Name PendingFileRenameOperations -ErrorAction SilentlyContinue) -ne $null)
  } catch { $reboot = $false }
  return @{
    last_boot_at = $os.LastBootUpTime.ToUniversalTime().ToString('o')
    reboot_pending = [bool]$reboot
  }
}
