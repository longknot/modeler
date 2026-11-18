import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { browsers, dist, runBrowser, startServer } from './browser-harness.js';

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

  const server = await startServer(harnessHtml());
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
