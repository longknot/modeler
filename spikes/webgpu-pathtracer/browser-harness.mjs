import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// Reuse the wrapper's installed browser tooling; do not add a library dependency.
const { chromium } = await import(
  new URL('../../../webapp/node_modules/playwright/index.mjs', import.meta.url).href
);
export async function withBrowser(run) {
  const server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('../../', import.meta.url)),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  let browser;
  try {
    await server.listen();
    const address = server.httpServer.address();
    assert.ok(address && typeof address !== 'string');
    browser = await chromium.launch({
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
      headless: true,
      args: [
        '--no-sandbox',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--enable-unsafe-webgpu',
        '--use-vulkan=swiftshader',
        '--enable-features=Vulkan',
        '--disable-vulkan-surface',
      ],
    });
    await run({ browser, url: `http://127.0.0.1:${address.port}/spikes/webgpu-pathtracer/` });
  } finally {
    await browser?.close();
    await server.close();
  }
}
