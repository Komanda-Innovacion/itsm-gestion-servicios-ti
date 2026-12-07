function Get-EndpointInventory {
  $cs = Get-CimInstance Win32_ComputerSystem
  $os = Get-CimInstance Win32_OperatingSystem
  $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
  $bios = Get-CimInstance Win32_BIOS | Select-Object -First 1
  try { $uuid = (Get-CimInstance Win32_ComputerSystemProduct | Select-Object -First 1).UUID } catch { $uuid = $null }
  try { $serial = (Get-CimInstance Win32_BIOS | Select-Object -First 1).SerialNumber } catch { $serial = $null }

  $drives = @()
  foreach ($d in Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3") {
    $total = [math]::Round($d.Size / 1GB, 2); $free = [math]::Round($d.FreeSpace / 1GB, 2)
    $drives += @{ drive_letter = $d.DeviceID; label = $d.VolumeName; total_gb = $total; free_gb = $free; drive_type = 'fixed' }
  }

  $deviceType = 'workstation'
  if ($os.ProductType -eq 3 -or $os.ProductType -eq 2) { $deviceType = 'server' }
  elseif ($cs.PCSystemType -eq 2) { $deviceType = 'laptop' }

  return @{
    hostname = $env:COMPUTERNAME; system_uuid = $uuid; serial_number = $serial
    manufacturer = $cs.Manufacturer; model = $cs.Model
    domain_workgroup = $cs.Domain
    os_name = $os.Caption; os_edition = $os.BuildNumber
    os_version = $os.Version; os_build = $os.BuildNumber
    os_arch = $os.OSArchitecture; device_type = $deviceType
    cpu_model = $cpu.Name; cpu_cores = $cpu.NumberOfCores; cpu_threads = $cpu.NumberOfLogicalProcessors
    ram_total_mb = [math]::Round($cs.TotalPhysicalMemory / 1MB)
    ram_free_mb = [math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1KB)
    bios_manufacturer = $bios.Manufacturer; bios_version = $bios.SMBIOSBIOSVersion
    drives = $drives
  }
}
