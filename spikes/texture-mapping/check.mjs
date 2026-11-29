import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from '../../node_modules/vite/dist/node/index.js';
import { launchTestBrowser, withCleanup } from '../../scripts/browser-session.mjs';
const root = fileURLToPath(new URL('./', import.meta.url));
const server = await createServer({
  root,
  configFile: `${root}vite.config.mjs`,
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false },
});
let session;
await withCleanup(
  async () => {
    await server.listen();
    session = await launchTestBrowser();
    const context = await session.browser.newContext({ viewport: { width: 1100, height: 1050 } });
    await session.prepareContext(context);
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    const errors = [];
    const writes = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (r.method() !== 'GET') writes.push(r.url());
    });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`);
    await page.waitForFunction(() => document.querySelector('#status').dataset.state === 'ready');
    // Identity projection and zero lights isolate texture sampling from camera/lighting.
    const pixels = async (settings = {}) =>
      page.evaluate(async (settings) => {
        const { backend } = window.textureSpike;
        backend.setSettings(settings);
        const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
        backend.render({ viewProjection: identity, bones: [identity], cameraPosition: [0, 0, 3] });
        const data = await backend.capturePixels(64, 64);
        const at = (x, y) => Array.from(data.slice((y * 64 + x) * 4, (y * 64 + x) * 4 + 3));
        return {
          tl: at(16, 16),
          tr: at(48, 16),
          bl: at(16, 48),
          br: at(48, 48),
          near: at(31, 31),
          bytes: Array.from(data),
        };
      }, settings);
    const reference = await pixels();
    console.log('orientation pixels', reference.tl, reference.tr, reference.bl, reference.br);
    assert.ok(reference.tl[0] > reference.tl[1] * 2 && reference.tl[0] > reference.tl[2] * 2);
    assert.ok(reference.tr[1] > reference.tr[0] * 2);
    assert.ok(reference.bl[2] > reference.bl[0] * 2);
    assert.ok(reference.br[0] > reference.br[2] * 2 && reference.br[1] > reference.br[2] * 2);
    // sRGB red230 -> decode -> ambient .15 -> encode ≈96.
    assert.ok(Math.abs(reference.tl[0] - 96) < 5, 'linear-light sampling');
    const hue = await pixels({ hue: true });
    assert.notDeepEqual(hue.bytes, reference.bytes);
    const off = await pixels({ enabled: false, hue: false });
    assert.deepEqual((await pixels({ enabled: false, hue: true })).bytes, off.bytes);
    const repeat = await pixels({ scale: [2, 2] });
    const clamp = await pixels({ scale: [2, 2], wrap: 'clamp' });
    assert.notDeepEqual(repeat.bytes, clamp.bytes);
    assert.notDeepEqual((await pixels({ filter: 'linear' })).near, reference.near);
    // Compare texture-off pixels to an unmodified actual backend, not a shader string.
    const baseline = await page.evaluate(
      async (renderURL) => {
        const { createWebGL2Backend } = await import(renderURL);
        const { createModeler } = await import(renderURL.replace('/render/index.ts', '/index.ts'));
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const backend = createWebGL2Backend(canvas);
        const view = createModeler({ backend });
        view.compile(document.querySelector('#source').textContent);
        const id = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
        backend.render({ viewProjection: id, bones: [id], cameraPosition: [0, 0, 3] });
        const bytes = Array.from(await backend.capturePixels(64, 64));
        view.dispose();
        return bytes;
      },
      `/@fs${fileURLToPath(new URL('../../src/render/index.ts', import.meta.url))}`,
    );
    assert.deepEqual(off.bytes, baseline, 'texture off matches unmodified backend');
    // Real local input: use a solid image generated in-browser, then supply as a file.
    const png = await page.evaluate(async () => {
      const c = new OffscreenCanvas(8, 8);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ff00ff';
      ctx.fillRect(0, 0, 8, 8);
      return Array.from(new Uint8Array(await (await c.convertToBlob()).arrayBuffer()));
    });
    await page
      .locator('#file')
      .setInputFiles({ name: 'local.png', mimeType: 'image/png', buffer: Buffer.from(png) });
    await page.waitForFunction(() =>
      document.querySelector('#status').textContent.includes('Local image ready'),
    );
    const local = await pixels();
    assert.ok(local.tl[0] > 90 && local.tl[2] > 90 && local.tl[1] < 3);
    await page
      .locator('#file')
      .setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('invalid') });
    await page.waitForFunction(() => document.querySelector('#status').dataset.state === 'error');
    assert.deepEqual((await pixels()).bytes, local.bytes);
    await page.locator('#checker').click();
    assert.deepEqual((await pixels()).bytes, reference.bytes);
    // Capture through real Modeler PNG export and inspect decoded pixels.
    const capture = await page.evaluate(async () => {
      window.textureSpike.redraw();
      const blob = await window.textureSpike.view.exportPNG(384, 384);
      const bitmap = await createImageBitmap(blob);
      const c = new OffscreenCanvas(384, 384);
      const ctx = c.getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const data = ctx.getImageData(0, 0, 384, 384).data;
      return {
        size: blob.size,
        bytes: Array.from(new Uint8Array(await blob.arrayBuffer())),
        colored: Array.from(data).some((v, i) => i % 4 !== 3 && v > 40),
      };
    });
    assert.ok(capture.size > 1000 && capture.colored);
    await writeFile(`${root}reference.png`, Buffer.from(capture.bytes));
    await page.screenshot({ path: '/tmp/texture-mapping-spike.png', fullPage: true });
    // Context loss / restore must recover the accepted image.
    const supported = await page.evaluate(() => {
      const gl = window.textureSpike.canvas.getContext('webgl2');
      const ext = gl.getExtension('WEBGL_lose_context');
      if (!ext) return false;
      window.textureSpike.canvas.addEventListener(
        'webglcontextlost',
        () => {
          setTimeout(() => ext.restoreContext(), 100);
        },
        { once: true },
      );
      ext.loseContext();
      return true;
    });
    assert.equal(supported, true);
    await page.waitForFunction(() => !window.textureSpike.backend.isAvailable());
    await page.waitForFunction(() => window.textureSpike.backend.isAvailable());
    assert.deepEqual((await pixels()).bytes, reference.bytes);
    await page.selectOption('#model', 'sweep');
    assert.equal(await page.locator('#status').getAttribute('data-state'), 'ready');
    await page.setViewportSize({ width: 390, height: 900 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
      false,
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
    console.log(
      'PASS [TEX-S001] [TEX-S002] [TEX-S003] [TEX-S004] [TEX-S005] [TEX-S006] native GPU weights/orientation/linear color/hue/wrap/filter/local file/rejection/PNG/context restoration/mobile',
    );
    await context.close();
  },
  () =>
    withCleanup(
      async () => session?.close(),
      () => server.close(),
    ),
);
