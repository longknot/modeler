import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserConfiguration, launchTestBrowser, withCleanup } from './browser-session.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const dist = join(root, 'dist');

const MIME: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.map': 'application/json',
};

function isInside(parent: string, child: string): boolean {
  const relative = normalize(child).slice(normalize(parent).length);
  return relative.startsWith(sep) || relative === '';
}

export function startServer(
  html: string,
): Promise<{ readonly url: string; readonly close: () => Promise<void> }> {
  return new Promise((resolvePromise, reject) => {
    const server = createServer((request, response) => {
      const path = (request.url ?? '/').split('?')[0] ?? '/';
      if (process.env.BROWSER_SMOKE_DEBUG !== undefined) {
        process.stderr.write(`[browser-smoke] request ${path}\n`);
      }
      if (path === '/' || path === '/index.html') {
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        response.end(html);
        return;
      }
      const file = resolve(dist, `.${path}`);
      if (!isInside(dist, file) || !existsSync(file) || statSync(file).isDirectory()) {
        response.writeHead(404);
        response.end('not found');
        return;
      }
      response.writeHead(200, {
        'content-type': MIME[extname(file)] ?? 'application/octet-stream',
      });
      response.end(readFileSync(file));
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        reject(new Error('unable to determine harness port'));
        return;
      }
      resolvePromise({
        url: `http://127.0.0.1:${address.port}/`,
        close: () =>
          new Promise<void>((done, fail) =>
            server.close((error) => (error === undefined ? done() : fail(error))),
          ),
      });
    });
  });
}

export function browsers(): string[] {
  if (browserConfiguration().mode === 'native') return ['native-nvidia'];
  const cache = join(homedir(), '.cache', 'ms-playwright');
  const cached: string[] = [];
  if (existsSync(cache)) {
    for (const entry of readdirSync(cache)) {
      for (const executable of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const candidate = join(cache, entry, executable);
        if (existsSync(candidate)) cached.push(candidate);
      }
    }
  }
  return [
    process.env.CHROME_PATH ?? '',
    ...cached,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter((candidate) => candidate.length > 0 && existsSync(candidate));
}

/** Wait on actual fixture tasks, including asynchronous context events. */
export async function runBrowserPage(
  executable: string,
  url: string,
  extraArgs: readonly string[] = [],
): Promise<string> {
  const session = await launchTestBrowser({
    softwareExecutable: executable,
    softwareArgs: extraArgs,
  });
  return withCleanup(
    async () => {
      const page = await session.browser.newPage();
      await page.goto(url, { timeout: 15000 });
      try {
        await page.waitForFunction(
          () => {
            const text = document.getElementById('out')?.textContent;
            return !!text && text !== 'running';
          },
          undefined,
          { timeout: 45000 },
        );
      } catch (error) {
        const stage = await page
          .locator('canvas')
          .first()
          .getAttribute('data-stage')
          .catch(() => null);
        throw new Error(`Browser fixture timed out at ${stage}`, { cause: error });
      }
      return await page.locator('#out').innerText();
    },
    () => session.close(),
  );
}
