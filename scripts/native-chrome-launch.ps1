param([string]$OwnedProfile, [string]$ChromeExecutable)
$ErrorActionPreference = 'Stop'
if ((Split-Path -Parent $OwnedProfile).TrimEnd('\') -ne ([IO.Path]::GetTempPath()).TrimEnd('\') -or (Split-Path -Leaf $OwnedProfile) -notmatch '^modeler-native-test-[a-f0-9]{32}$') { throw 'Invalid owned profile' }
$process = $null
try {
  [void](New-Item -ItemType Directory -Path $OwnedProfile -ErrorAction Stop)
  [void](New-Item -ItemType Directory -Path (Join-Path $OwnedProfile 'downloads') -ErrorAction Stop)
  $arguments = @('--headless=new','--remote-debugging-port=0',('--user-data-dir="'+$OwnedProfile+'"'),'--force-high-performance-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding')
  $process = Start-Process -FilePath $ChromeExecutable -ArgumentList $arguments -PassThru
  $active = Join-Path $OwnedProfile 'DevToolsActivePort'
  for ($attempt=0; $attempt -lt 150 -and !(Test-Path -LiteralPath $active); $attempt++) { Start-Sleep -Milliseconds 100 }
  if (!(Test-Path -LiteralPath $active)) { throw 'Chrome did not publish a debugging endpoint within15s' }
  $lines = Get-Content -LiteralPath $active
  @{profile=$OwnedProfile;pid=$process.Id;port=[int]$lines[0]} | ConvertTo-Json -Compress
} catch {
  if ($process) {
    $owned = Get-CimInstance Win32_Process -Filter "ProcessId=$($process.Id)" -ErrorAction SilentlyContinue
    if ($owned -and $owned.CommandLine -and $owned.CommandLine.Contains($OwnedProfile)) { $ErrorActionPreference='Continue'; & taskkill.exe /PID $process.Id /T /F 2>$null | Out-Null; $ErrorActionPreference='Stop' }
  }
  Remove-Item -LiteralPath $OwnedProfile -Recurse -Force -ErrorAction SilentlyContinue
  throw
}
