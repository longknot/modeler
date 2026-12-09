import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transformWithEsbuild } from 'vite';
import { browsers, dist, runBrowserPage, startServer } from './browser-harness.js';

const executable = browsers()[0];
if (executable === undefined || !existsSync(join(dist, 'modeler.es.js'))) {
  process.stdout.write('[ANIM-R026] SKIP: Chromium or built library unavailable.\n');
} else {
  const fixture = await transformWithEsbuild(
    readFileSync(
      new URL('../test/conformance/animation/solar-browser-fixture.ts', import.meta.url),
      'utf8',
    ),
    'solar-browser-fixture.ts',
    { loader: 'ts', target: 'es2022' },
  );
  const source = readFileSync(
    new URL('../test/fixtures/models/anim-solar-hierarchy.mdg', import.meta.url),
    'utf8',
  );
  const server =
    await startServer(`<!doctype html><html><body><pre id="out">running</pre><script type="module">
    import { createModeler } from '/modeler.es.js';
    import { createWebGL2Backend, createWebGPUBackend } from '/render.js';
    ${fixture.code}
    try { document.getElementById('out').textContent = JSON.stringify(await runSolarBrowser(createModeler, createWebGL2Backend, createWebGPUBackend, ${JSON.stringify(source)})); }
    catch(error) { document.getElementById('out').textContent = JSON.stringify({error: String(error)}); }
  </script></body></html>`);
  try {
    const result = JSON.parse(
      await runBrowserPage(executable, server.url, [
        '--enable-unsafe-webgpu',
        '--use-vulkan=swiftshader',
        '--enable-features=Vulkan',
        '--disable-vulkan-surface',
      ]),
    ) as { error?: string; skip?: string; renderers?: string[] };
    if (result.skip !== undefined) process.stdout.write(`[ANIM-R026] SKIP: ${result.skip}\n`);
    else {
      if (result.error !== undefined || result.renderers?.length !== 2)
        throw new Error(`Solar conformance failed: ${JSON.stringify(result)}`);
      process.stdout.write(`[ANIM-R026] PASS: ${JSON.stringify(result)}\n`);
    }
  } finally {
    await server.close();
  }
}
