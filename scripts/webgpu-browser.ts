import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transformWithEsbuild } from 'vite';
import { browsers, dist, runBrowserPage, startServer } from './browser-harness.js';

const executable = browsers()[0];
if (executable === undefined || !existsSync(join(dist, 'render.js'))) {
  process.stdout.write(
    '[RND-R033] SKIP: Chromium or built render entry unavailable; build and set CHROME_PATH.\n',
  );
} else {
  const source = readFileSync(
    new URL('../test/conformance/webgpu/browser-fixture.ts', import.meta.url),
    'utf8',
  );
  const fixture = await transformWithEsbuild(source, 'browser-fixture.ts', {
    loader: 'ts',
    target: 'es2022',
  });
  const html = `<!doctype html><html><body><pre id="out">running</pre><script type="module">
    import { createWebGPUBackend, createWebGL2Backend } from '/render.js';
    ${fixture.code}
    try { document.getElementById('out').textContent=JSON.stringify(await runWebGPUContract(createWebGPUBackend, createWebGL2Backend)); }
    catch(error) { document.getElementById('out').textContent=JSON.stringify({error:String(error)}); }
  </script></body></html>`;
  const server = await startServer(html);
  try {
    const output = await runBrowserPage(executable, server.url, [
      '--enable-unsafe-webgpu',
      '--use-vulkan=swiftshader',
      '--enable-features=Vulkan',
      '--disable-vulkan-surface',
    ]);
    const result = JSON.parse(output) as {
      error?: string;
      skip?: string;
      renderer?: string;
      recovery?: string;
    };
    if (result.skip !== undefined) process.stdout.write(`[RND-R033] SKIP: ${result.skip}\n`);
    else {
      if (result.error !== undefined || result.renderer === undefined)
        throw new Error(`Browser conformance failed: ${JSON.stringify(result)}`);
      process.stdout.write(`[RND-R033] PASS: ${JSON.stringify(result)}\n`);
    }
  } finally {
    await server.close();
  }
}
