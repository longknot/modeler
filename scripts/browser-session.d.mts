import type { Browser, BrowserContext, Download } from 'playwright';
export interface BrowserConfiguration {
  mode: 'native' | 'swiftshader';
  chromePath: string;
  powershellPath: string;
  softwareExecutable: string | undefined;
}
export interface BrowserSession {
  browser: Browser;
  mode: 'native' | 'swiftshader';
  gpu: unknown;
  prepareContext(context: BrowserContext): Promise<void>;
  downloadPath(download: Download): Promise<string>;
  close(): Promise<void>;
}
export interface BrowserOptions {
  environment?: Record<string, string | undefined>;
  softwareExecutable?: string;
  softwareArgs?: readonly string[];
}
export function browserConfiguration(
  environment?: Record<string, string | undefined>,
): BrowserConfiguration;
export function softwareFlags(): string[];
export function validateNativeAdapter(info: unknown): unknown;
export function windowsPathToLinux(path: string): string;
export function resolveDownloadPath(
  download: Pick<Download, 'failure' | 'path'>,
  directory?: string | null,
  inspect?: (path: string) => Promise<{ isFile(): boolean }>,
): Promise<string>;
export function runPowerShell(
  source: string,
  configuration: BrowserConfiguration,
): Promise<unknown>;
export function launchNativeChrome(
  configuration: BrowserConfiguration,
  run?: (source: string, configuration: BrowserConfiguration) => Promise<unknown>,
): Promise<unknown>;
export function cleanupNativeChrome(
  launch: { profile: string },
  configuration: BrowserConfiguration,
  run?: (source: string, configuration: BrowserConfiguration) => Promise<unknown>,
): Promise<unknown>;
export function createBrowserLauncher(
  dependencies: unknown,
): (options?: BrowserOptions) => Promise<BrowserSession>;
export function launchTestBrowser(options?: BrowserOptions): Promise<BrowserSession>;
export function withCleanup<T>(
  action: () => Promise<T>,
  cleanup: () => Promise<unknown>,
): Promise<T>;
