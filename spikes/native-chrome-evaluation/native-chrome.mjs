import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
const execute = promisify(execFile);
const powershell = '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
export async function runPowerShell(source) {
  const encoded = Buffer.from(source, 'utf16le').toString('base64');
  const { stdout } = await execute(
    powershell,
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    { timeout: 30000, maxBuffer: 1048576 },
  );
  return JSON.parse(stdout.trim());
}
export async function launchNative(highPerformance = false) {
  const source = await readFile(new URL('./launch.ps1', import.meta.url), 'utf8');
  return runPowerShell(`& {\n${source}\n} ${highPerformance ? '-HighPerformance' : ''}`);
}
export async function cleanupNative(launch) {
  const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
  return runPowerShell(`
$ErrorActionPreference='Stop'
$profile=${quote(launch.profile)}
$ownedPid=${Number(launch.pid)}
if (!(Split-Path -Leaf $profile).StartsWith('modeler-native-eval-') -or !$profile.StartsWith([IO.Path]::GetTempPath())) { throw 'Unexpected evaluation profile path' }
$process=Get-CimInstance Win32_Process -Filter "ProcessId=$ownedPid" -ErrorAction SilentlyContinue
if ($process -and $process.CommandLine -and $process.CommandLine.Contains($profile)) { & taskkill.exe /PID $ownedPid /T /F | Out-Null }
for ($attempt=0; $attempt -lt 50 -and (Test-Path -LiteralPath $profile); $attempt++) {
 try { Remove-Item -LiteralPath $profile -Recurse -Force -ErrorAction Stop }
 catch { Start-Sleep -Milliseconds 100 }
}
@{profileRemoved=!(Test-Path -LiteralPath $profile)} | ConvertTo-Json -Compress
`);
}
