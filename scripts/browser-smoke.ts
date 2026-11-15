import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

const SHAPES = [
  'startshape SCENE',
  'minsize 0.02',
  'duration 60',
  '',
  'rule SCENE {',
  '  LINETO { x 0.5 y 0.5 R 0.95 G 0.65 B 0.2 }',
  '  LINETO { x 0.5 y -0.5 R 0.95 G 0.65 B 0.2 }',
  '  LINETO { x -0.5 y -0.5 R 0.95 G 0.65 B 0.2 }',
  '  LINETO { x -0.5 y 0.5 R 0.95 G 0.65 B 0.2 }',
  '  LINETO { x 0.5 y 0.5 R 0.95 G 0.65 B 0.2 }',
  '}',
].join('\n');

const SPHERE = [
  'startshape SCENE',
  'duration 60',
  '',
  'isosurface SPHERE {',
  '  xyz -0.8 0.8 24',
  '  function { 0.64 - (x*x + y*y + z*z) }',
  '}',
  '',
  'rule SCENE {',
  '  R 0.95 G 0.65 B 0.2 A 1',
  '  SPHERE',
  '}',
].join('\n');

export interface PixelStats {
  readonly compiled: 'ok' | readonly unknown[];
  readonly direct: {
    readonly nonzeroRgb: number;
    readonly transparent: number;
    readonly maxRgb: number;
    readonly maxAlpha: number;
  };
  readonly png: {
    readonly size: number;
    readonly nonzeroRgb: number;
    readonly transparent: number;
    readonly maxRgb: number;
    readonly maxAlpha: number;
  };
}

function harnessHtml(): string {
  return [
    '<!doctype html>',
    '<html><head><meta charset="utf-8"><title>render smoke</title>',
    '<script type="module">',
    "import { createModeler } from '/modeler.es.js';",
    `const SHAPES = ${JSON.stringify(SHAPES)};`,
    `const SPHERE = ${JSON.stringify(SPHERE)};`,
    'function reduce(data) {',
    '  let nonzeroRgb = 0, transparent = 0, maxRgb = 0, maxAlpha = 0;',
    '  for (let i = 0; i < data.length; i += 4) {',
    '    const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];',
    '    if (r + g + b > 0) nonzeroRgb++;',
    '    if (a === 0) transparent++;',
    '    maxRgb = Math.max(maxRgb, r, g, b);',
    '    maxAlpha = Math.max(maxAlpha, a);',
    '  }',
    '  return { nonzeroRgb, transparent, maxRgb, maxAlpha };',
    '}',
    'async function run(source) {',
    "  const canvas = document.createElement('canvas');",
    '  canvas.width = 400; canvas.height = 300;',
    '  document.body.appendChild(canvas);',
    '  const view = createModeler({ element: canvas });',
    '  const result = view.compile(source);',
    '  if (!result.ok) return { compiled: result.diagnostics, direct: null, png: null };',
    "  const gl = canvas.getContext('webgl2');",
    '  const pixels = new Uint8Array(400 * 300 * 4);',
    '  gl.bindFramebuffer(gl.FRAMEBUFFER, null);',
    '  gl.readPixels(0, 0, 400, 300, gl.RGBA, gl.UNSIGNED_BYTE, pixels);',
    '  const direct = reduce(pixels);',
    '  const blob = await view.exportPNG(64, 64);',
    '  const bitmap = await createImageBitmap(blob);',
    '  const off = new OffscreenCanvas(64, 64);',
    "  const ctx = off.getContext('2d');",
    '  ctx.drawImage(bitmap, 0, 0);',
    '  const image = ctx.getImageData(0, 0, 64, 64).data;',
    '  const png = { size: blob.size, ...reduce(image) };',
    '  view.dispose();',
    "  return { compiled: 'ok', direct, png };",
    '}',
    'try {',
    '  const shapes = await run(SHAPES);',
    '  const sphere = await run(SPHERE);',
    "  document.getElementById('out').textContent = JSON.stringify({ shapes, sphere });",
    '} catch (error) {',
    "  document.getElementById('out').textContent = JSON.stringify({ error: String(error) });",
    '}',
    '</script></head><body><pre id="out">running</pre></body></html>',
  ].join('\n');
}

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

function startServer(): Promise<{ readonly url: string; readonly close: () => Promise<void> }> {
  const html = harnessHtml();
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

function browsers(): string[] {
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

function runBrowser(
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

async function main(): Promise<void> {
  if (!existsSync(join(dist, 'modeler.es.js'))) {
    process.stdout.write('[browser-smoke] SKIP: run `npm run build` first (dist is missing).\n');
    return;
  }
  const executable = browsers()[0];
  if (executable === undefined) {
    process.stdout.write(
      '[browser-smoke] SKIP: no Chromium found; set CHROME_PATH to run this integration check.\n',
    );
    return;
  }

  const server = await startServer();
  try {
    const run = await runBrowser(executable, [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu-sandbox',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--disable-dev-shm-usage',
      '--virtual-time-budget=15000',
      '--dump-dom',
      server.url,
    ]);
    const match = /<pre id="out">([^<]*)<\/pre>/.exec(run.stdout);
    if (match === null) {
      throw new Error(
        `no harness output (exit ${run.status}); stdout: ${run.stdout.slice(-1000)}; stderr: ${run.stderr.slice(-500)}`,
      );
    }
    const output = JSON.parse(match[1] ?? '{}') as {
      readonly error?: string;
      readonly shapes?: PixelStats;
      readonly sphere?: PixelStats;
    };
    if (output.error !== undefined) throw new Error(output.error);

    for (const name of ['shapes', 'sphere'] as const) {
      const scene = output[name];
      if (scene === undefined || scene.compiled !== 'ok') {
        throw new Error(`${name} did not compile cleanly`);
      }
      for (const surface of ['direct', 'png'] as const) {
        const stats = scene[surface];
        if (stats.nonzeroRgb === 0) throw new Error(`${name} ${surface} rendered black`);
        if (stats.maxAlpha !== 255) {
          throw new Error(`${name} ${surface} is not opaque (max alpha ${stats.maxAlpha})`);
        }
      }
      process.stdout.write(
        `[browser-smoke] ${name}: direct rgb=${scene.direct.nonzeroRgb} png rgb=${scene.png.nonzeroRgb}\n`,
      );
    }
    process.stdout.write(
      '[browser-smoke] PASS: real WebGL2 canvas and PNG capture are non-black.\n',
    );
  } finally {
    await server.close();
  }
}

await main();
