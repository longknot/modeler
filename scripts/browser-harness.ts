import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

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

export function runBrowser(
  executable: string,
  args: readonly string[],
): Promise<{ readonly status: number | null; readonly stdout: string; readonly stderr: string }> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(executable, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('browser timed out after 90s'));
    }, 90_000);
    child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk));
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (status) => {
      clearTimeout(timer);
      resolvePromise({
        status,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
      });
    });
  });
}

/** Waits on actual browser tasks, including asynchronous WebGL context events. */
export async function runBrowserPage(
  executable: string,
  url: string,
  extraArgs: readonly string[] = [],
): Promise<string> {
  const child = spawn(
    executable,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu-sandbox',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--disable-dev-shm-usage',
      ...extraArgs,
      '--remote-debugging-port=0',
      `--user-data-dir=${mkdtempSync(join(tmpdir(), 'modeler-render-'))}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  const profile = child.spawnargs
    .find((argument) => argument.startsWith('--user-data-dir='))
    ?.slice('--user-data-dir='.length);
  let socket: WebSocket | undefined;
  let sequence = 0;
  const pending = new Map<
    number,
    { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void }
  >();
  const timer = setTimeout(() => {
    for (const request of pending.values()) request.reject(new Error('Browser task timed out'));
    child.kill('SIGKILL');
  }, 60_000);
  try {
    const endpoint = await new Promise<string>((resolveEndpoint, reject) => {
      let stderr = '';
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
        const match = /DevTools listening on (ws:\/\/\S+)/.exec(stderr);
        if (match?.[1] !== undefined) resolveEndpoint(match[1]);
      });
      child.on('error', reject);
      child.on('exit', (code) =>
        reject(new Error(`Browser exited (${code}): ${stderr.slice(-500)}`)),
      );
    });
    const connection = new WebSocket(endpoint);
    socket = connection;
    await new Promise<void>((resolveOpen, reject) => {
      connection.addEventListener('open', () => resolveOpen(), { once: true });
      connection.addEventListener('error', () => reject(new Error('DevTools connection failed')), {
        once: true,
      });
    });
    connection.addEventListener('message', (event) => {
      if (process.env.BROWSER_SMOKE_DEBUG !== undefined)
        process.stderr.write(`${String(event.data).slice(0, 2000)}\n`);
      const message = JSON.parse(String(event.data)) as {
        id?: number;
        result?: Record<string, unknown>;
        error?: { message: string };
      };
      if (message.id === undefined) return;
      const request = pending.get(message.id);
      pending.delete(message.id);
      if (message.error !== undefined) request?.reject(new Error(message.error.message));
      else request?.resolve(message.result ?? {});
    });
    const send = (
      method: string,
      params: Record<string, unknown> = {},
      sessionId?: string,
    ): Promise<Record<string, unknown>> =>
      new Promise((resolveMessage, reject) => {
        const id = ++sequence;
        pending.set(id, { resolve: resolveMessage, reject });
        connection.send(
          JSON.stringify({ id, method, params, ...(sessionId === undefined ? {} : { sessionId }) }),
        );
      });
    const target = await send('Target.createTarget', { url: 'about:blank' });
    const attached = await send('Target.attachToTarget', {
      targetId: target.targetId,
      flatten: true,
    });
    const sessionId = String(attached.sessionId);
    await send('Page.enable', {}, sessionId);
    if (process.env.BROWSER_SMOKE_DEBUG !== undefined) {
      await send('Log.enable', {}, sessionId);
      await send('Runtime.enable', {}, sessionId);
    }
    await send('Page.navigate', { url }, sessionId);
    const evaluation = await send(
      'Runtime.evaluate',
      {
        expression: `new Promise((resolve,reject)=>{const deadline=Date.now()+45000;function poll(){const text=document.getElementById('out')?.textContent;if(text&&text!=='running')resolve(text);else if(Date.now()>deadline)reject(new Error('WebGL2 fixture timed out at '+document.querySelector('canvas')?.dataset.stage));else setTimeout(poll,20);}poll();})`,
        awaitPromise: true,
        returnByValue: true,
      },
      sessionId,
    );
    if (evaluation.exceptionDetails !== undefined)
      throw new Error(`Browser fixture error: ${JSON.stringify(evaluation.exceptionDetails)}`);
    return String((evaluation.result as { value?: unknown } | undefined)?.value);
  } finally {
    clearTimeout(timer);
    if (child.pid !== undefined && child.exitCode === null && child.signalCode === null) {
      const exited = new Promise<void>((resolveExit) => child.once('exit', () => resolveExit()));
      // Graceful shutdown lets Chromium stop its workers before removing the profile.
      const force = setTimeout(() => child.kill('SIGKILL'), 2_000);
      if (socket?.readyState === WebSocket.OPEN)
        socket.send(JSON.stringify({ id: ++sequence, method: 'Browser.close' }));
      else child.kill('SIGKILL');
      await exited;
      clearTimeout(force);
    }
    socket?.close();
    if (profile !== undefined)
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
}
