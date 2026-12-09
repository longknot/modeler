param([switch]$HighPerformance)
$ErrorActionPreference = 'Stop'
$profile = Join-Path ([IO.Path]::GetTempPath()) ('modeler-native-eval-' + [Guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory -Path $profile)
$chrome = 'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'
$arguments = @('--headless=new', '--remote-debugging-port=0', ('--user-data-dir="' + $profile + '"'), '--no-first-run', '--no-default-browser-check', '--disable-background-networking')
if ($HighPerformance) { $arguments += '--force-high-performance-gpu' }
$process = Start-Process -FilePath $chrome -ArgumentList $arguments -PassThru
$active = Join-Path $profile 'DevToolsActivePort'
for ($attempt = 0; $attempt -lt 150 -and !(Test-Path $active); $attempt++) { Start-Sleep -Milliseconds 100 }
if (!(Test-Path $active)) {
  Stop-Process -Id $process.Id -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $profile -Recurse -Force -ErrorAction SilentlyContinue
  throw 'Chrome did not publish its debugging endpoint'
}
$lines = Get-Content -LiteralPath $active
@{ pid = $process.Id; profile = $profile; port = [int]$lines[0]; websocketPath = [string]$lines[1]; highPerformance = [bool]$HighPerformance } | ConvertTo-Json -Compress
