import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { basename, win32 } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
const execute = promisify(execFile);
const ownedName = /^modeler-native-test-[a-f0-9]{32}$/;
const artifactName = /^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i;
const psLiteral = (value) => `'${String(value).replaceAll("'", "''")}'`;
export function browserConfiguration(environment = process.env) {
  const mode = environment.MODELER_BROWSER ?? 'native';
  if (!['native', 'swiftshader'].includes(mode))
    throw Error('MODELER_BROWSER must be native or swiftshader');
  return {
    mode,
    chromePath:
      environment.WINDOWS_CHROME_PATH ??
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    powershellPath:
      environment.MODELER_POWERSHELL_PATH ??
      '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',
    softwareExecutable: environment.CHROME_PATH,
  };
}
export function softwareFlags() {
  return [
    '--no-sandbox',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--enable-unsafe-webgpu',
    '--use-vulkan=swiftshader',
    '--enable-features=Vulkan',
    '--disable-vulkan-surface',
  ];
}
export function validateNativeAdapter(info) {
  if (info?.vendor?.toLowerCase() !== 'nvidia' || info.isFallbackAdapter !== false)
    throw Error(
      `Native NVIDIA adapter required, received ${JSON.stringify(info)}. Use MODELER_BROWSER=swiftshader explicitly for software tests.`,
    );
  return info;
}
export function windowsPathToLinux(path) {
  const match = /^([a-z]):[\\/](.*)$/i.exec(path);
  if (!match || path.includes('\0') || match[2].split(/[\\/]/).some((part) => part === '..'))
    throw Error('Unsupported Windows artifact path');
  return `/mnt/${match[1].toLowerCase()}/${match[2].replaceAll('\\', '/')}`;
}
export async function resolveDownloadPath(download, directory = null, inspect = stat) {
  const failed = await download.failure();
  if (failed) throw Error(`Download failed: ${failed}`);
  const logical = await download.path();
  if (!logical) throw Error('Download has no artifact path');
  let path = logical;
  if (directory) {
    const name = basename(logical.replaceAll('\\', '/'));
    if (!artifactName.test(name)) throw Error('Invalid download artifact GUID');
    path = `${windowsPathToLinux(directory)}/${name}`;
  }
  const metadata = await inspect(path);
  if (!metadata.isFile()) throw Error('Download artifact is not a regular file');
  return path;
}
export async function runPowerShell(source, configuration) {
  const encoded = Buffer.from(
    `[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)\n${source}`,
    'utf16le',
  ).toString('base64');
  const { stdout } = await execute(
    configuration.powershellPath,
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    { timeout: 30000, maxBuffer: 1048576 },
  );
  return JSON.parse(stdout.trim());
}
export async function cleanupNativeChrome(launch, configuration, run = runPowerShell) {
  if (!ownedName.test(win32.basename(launch.profile)) || launch.profile.includes('\0'))
    throw Error('Refusing foreign browser profile cleanup');
  const token = win32.basename(launch.profile);
  const result = await run(
    `
$ErrorActionPreference='Stop'
$ownedProfile=${psLiteral(launch.profile)}
if ((Split-Path -Parent $ownedProfile).TrimEnd('\\') -ne ([IO.Path]::GetTempPath()).TrimEnd('\\') -or (Split-Path -Leaf $ownedProfile) -notmatch '^modeler-native-test-[a-f0-9]{32}$') { throw 'Refusing foreign profile' }
$token=${psLiteral(token)}
$processes=Get-CimInstance Win32_Process -Filter "CommandLine LIKE '%$token%'" -ErrorAction SilentlyContinue
foreach($process in $processes){
 if ($process.CommandLine -and $process.CommandLine.Contains($ownedProfile) -and $process.CommandLine -notmatch '--type=') { $ErrorActionPreference='Continue'; & taskkill.exe /PID $process.ProcessId /T /F 2>$null | Out-Null; $ErrorActionPreference='Stop' }
}
for($attempt=0;$attempt -lt 50 -and (Test-Path -LiteralPath $ownedProfile);$attempt++){
 try{Remove-Item -LiteralPath $ownedProfile -Recurse -Force -ErrorAction Stop}catch{Start-Sleep -Milliseconds 100}
}
@{profileRemoved=!(Test-Path -LiteralPath $ownedProfile)}|ConvertTo-Json -Compress
`,
    configuration,
  );
  if (!result.profileRemoved) throw Error('Owned native browser profile cleanup failed');
  return result;
}
export async function launchNativeChrome(configuration, run = runPowerShell) {
  const temp = await run('[IO.Path]::GetTempPath() | ConvertTo-Json -Compress', configuration);
  const profile = win32.join(temp, `modeler-native-test-${randomUUID().replaceAll('-', '')}`);
  const launch = { profile };
  try {
    const source = await readFile(new URL('./native-chrome-launch.ps1', import.meta.url), 'utf8');
    return await run(
      `& {\n${source}\n} -OwnedProfile ${psLiteral(profile)} -ChromeExecutable ${psLiteral(configuration.chromePath)}`,
      configuration,
    );
  } catch (error) {
    try {
      await cleanupNativeChrome(launch, configuration, run);
    } catch (cleanup) {
      throw new AggregateError([error, cleanup], 'Native launch and cleanup failed');
    }
    throw error;
  }
}
async function verifyGpu(browser) {
  const page = await browser.newPage();
  try {
    await page.route('**/*', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
    );
    await page.goto('http://127.0.0.1/native-gpu-check.html', { timeout: 10000 });
    return await page.evaluate(async () => {
      const adapter = await navigator.gpu?.requestAdapter();
      if (!adapter) return null;
      // Keep a real device alive until the owned browser closes as a precaution
      // against observed native instance loss between probing and test use.
      globalThis.__modelerNativeDevice = await adapter.requestDevice();
      return {
        vendor: adapter.info.vendor,
        architecture: adapter.info.architecture,
        isFallbackAdapter: adapter.info.isFallbackAdapter ?? adapter.isFallbackAdapter ?? null,
      };
    });
  } catch (error) {
    await page.close().catch(() => {});
    throw error;
  }
}
async function bounded(promise, ms, label) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error(`${label} timed out`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export function createBrowserLauncher(dependencies) {
  return async function launchTestBrowser(options = {}) {
    const config = browserConfiguration(options.environment);
    let launch;
    let browser;
    let closePromise;
    const close = () => {
      closePromise ??= (async () => {
        const errors = [];
        if (browser) {
          if (config.mode === 'native')
            try {
              const session = await browser.newBrowserCDPSession();
              await bounded(session.send('Browser.close'), 5000, 'Browser close');
            } catch {
              /* Closed transport is expected during Browser.close. */
            }
          try {
            await bounded(browser.close(), 5000, 'Playwright close');
          } catch (error) {
            if (config.mode === 'swiftshader') errors.push(error);
          }
        }
        if (launch)
          try {
            await dependencies.cleanupNative(launch, config);
          } catch (error) {
            errors.push(error);
          }
        if (errors.length) throw new AggregateError(errors, 'Browser cleanup failed');
      })();
      return closePromise;
    };
    try {
      let gpu = null;
      if (config.mode === 'native') {
        launch = await dependencies.launchNative(config);
        browser = await dependencies.connect(`http://127.0.0.1:${launch.port}`, { timeout: 10000 });
        gpu = validateNativeAdapter(
          await bounded(dependencies.verifyGpu(browser), 15000, 'NVIDIA verification'),
        );
      } else
        browser = await dependencies.launchSoftware({
          headless: true,
          ...((options.softwareExecutable ?? config.softwareExecutable)
            ? { executablePath: options.softwareExecutable ?? config.softwareExecutable }
            : {}),
          args: [...softwareFlags(), ...(options.softwareArgs ?? [])],
        });
      dependencies.log?.(
        `[browser] ${config.mode} ${browser.version?.() ?? 'unknown-browser'}${gpu ? ` ${gpu.vendor}/${gpu.architecture ?? 'unknown'} fallback=false` : ''}`,
      );
      const directory = launch ? win32.join(launch.profile, 'downloads') : null;
      return {
        browser,
        mode: config.mode,
        gpu,
        close,
        async prepareContext(context) {
          if (!directory) return;
          const page = await context.newPage();
          let session;
          let root;
          try {
            session = await context.newCDPSession(page);
            const { targetInfo } = await session.send('Target.getTargetInfo');
            root = await browser.newBrowserCDPSession();
            await root.send('Browser.setDownloadBehavior', {
              behavior: 'allowAndName',
              browserContextId: targetInfo.browserContextId,
              downloadPath: directory,
              eventsEnabled: true,
            });
          } finally {
            // Chrome scopes download behavior to this CDP session; keep it until browser close.
            await session?.detach().catch(() => {});
            await page.close().catch(() => {});
          }
        },
        downloadPath: (download) => resolveDownloadPath(download, directory),
      };
    } catch (error) {
      let cleanupError;
      try {
        await close();
      } catch (failure) {
        cleanupError = failure;
      }
      const cause = cleanupError ? new AggregateError([error, cleanupError]) : error;
      throw new Error(
        `${config.mode} browser failed: ${error?.message ?? String(error)}. Native requires Windows interop/Chrome/NVIDIA; use MODELER_BROWSER=swiftshader explicitly for software tests.`,
        { cause },
      );
    }
  };
}
export const launchTestBrowser = createBrowserLauncher({
  launchNative: launchNativeChrome,
  cleanupNative: cleanupNativeChrome,
  connect: (...args) => chromium.connectOverCDP(...args),
  launchSoftware: (options) => chromium.launch(options),
  verifyGpu,
  log: (message) => console.log(message),
});
export async function withCleanup(action, cleanup) {
  let failed = false;
  let failure;
  let value;
  try {
    value = await action();
  } catch (error) {
    failed = true;
    failure = error;
  }
  try {
    await cleanup();
  } catch (error) {
    if (failed) throw new AggregateError([failure, error], 'Operation and cleanup failed');
    throw error;
  }
  if (failed) throw failure;
  return value;
}
