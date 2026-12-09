import assert from 'node:assert/strict';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createServer } from '../../node_modules/vite/dist/node/index.js';
import { launchTestBrowser, withCleanup } from '../../scripts/browser-session.mjs';
import { toWoff } from './fixtures.mjs';
const root = fileURLToPath(new URL('./', import.meta.url));
const server = await createServer({
  root,
  configFile: `${root}vite.config.mjs`,
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false },
});
let session;
const rows = [];
await withCleanup(
  async () => {
    await server.listen();
    session = await launchTestBrowser();
    const context = await session.browser.newContext({ viewport: { width: 1100, height: 1200 } });
    await session.prepareContext(context);
    const page = await context.newPage();
    const errors = [];
    const writes = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (r.method() !== 'GET') writes.push(r.url());
    });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`);
    await page.waitForFunction(() => document.querySelector('#status').dataset.state === 'empty');
    const ready = () =>
      page.waitForFunction(
        () => ['ready', 'error'].includes(document.querySelector('#status').dataset.state),
        undefined,
        { timeout: 25000 },
      );
    const load = async (path) => {
      await page.locator('#file').setInputFiles({
        name: path.split('/').at(-1),
        mimeType: 'font/ttf',
        buffer: await readFile(path),
      });
      await ready();
      assert.equal(
        await page.locator('#status').getAttribute('data-state'),
        'ready',
        await page.locator('#status').textContent(),
      );
      return JSON.parse(await page.locator('#status').getAttribute('data-stats'));
    };
    const change = async (id, value) => {
      const revision = Number((await page.locator('#status').getAttribute('data-revision')) ?? 0);
      await page.locator(`#${id}`).evaluate((e, value) => {
        e.value = value;
        e.dispatchEvent(new Event('input', { bubbles: true }));
      }, value);
      await page.waitForFunction(
        (r) => Number(document.querySelector('#status').dataset.revision) > r,
        revision,
      );
      await ready();
      assert.equal(
        await page.locator('#status').getAttribute('data-state'),
        'ready',
        await page.locator('#status').textContent(),
      );
      return JSON.parse(await page.locator('#status').getAttribute('data-stats'));
    };
    await page.locator('#sweep').evaluate((e) => {
      e.value = 'extrude';
    });
    await page.locator('#depth').evaluate((e) => {
      e.value = '.12';
    });
    await page.locator('#text').fill('BO Åé WebGPU');
    for (const parser of ['typr', 'opentype']) {
      await page.locator('#parser').evaluate((e, value) => {
        e.value = value;
      }, parser);
      for (const path of [
        '/usr/share/fonts/truetype/noto/NotoSansMono-Regular.ttf',
        '/usr/share/fonts/opentype/tlwg/Loma.otf',
      ]) {
        const s = await load(path);
        assert.ok(s.triangles > 100 && s.holes >= 4 && s.curveCount > 0);
        assert.deepEqual(s.missing, []);
        rows.push({ ...s, fontFile: path.split('/').at(-1) });
      }
    }
    await page.locator('#file').setInputFiles({
      name: 'local.woff',
      mimeType: 'font/woff',
      buffer: toWoff(await readFile('/usr/share/fonts/truetype/noto/NotoSansMono-Regular.ttf')),
    });
    await ready();
    assert.equal(await page.locator('#status').getAttribute('data-state'), 'ready');
    await load('/usr/share/fonts/truetype/noto/NotoSansMono-Regular.ttf');
    await change('text', 'O');
    await change('depth', '0');
    const screenshot = await page.locator('#gpu').screenshot({ path: '/tmp/font-outlines-O.png' });
    const hole = await page.evaluate(
      async (bytes) => {
        const image = await createImageBitmap(
          new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
        );
        const canvas = new OffscreenCanvas(image.width, image.height);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        const { data } = ctx.getImageData(0, 0, image.width, image.height);
        let left = image.width;
        let right = 0;
        let top = image.height;
        let bottom = 0;
        let count = 0;
        for (let y = 0; y < image.height; y++)
          for (let x = 0; x < image.width; x++) {
            const i = (y * image.width + x) * 4;
            if (data[i + 2] > 100 && data[i + 2] > data[i] * 1.3) {
              left = Math.min(left, x);
              right = Math.max(right, x);
              top = Math.min(top, y);
              bottom = Math.max(bottom, y);
              count++;
            }
          }
        const center =
          (Math.floor((top + bottom) / 2) * image.width + Math.floor((left + right) / 2)) * 4;
        return { count, centerBlue: data[center + 2] };
      },
      [...screenshot],
    );
    assert.ok(hole.count > 1000 && hole.centerBlue < 70, JSON.stringify(hole));
    await change('text', 'BO Åé WebGPU');
    await change('depth', '.2');
    await page.locator('#angle').evaluate((e) => {
      e.value = '.4';
      e.dispatchEvent(new Event('input'));
    });
    await page.screenshot({ path: '/tmp/font-outlines-spike.png' });
    await page.waitForTimeout(500);
    for (const [button, name] of [
      ['png', 'font-scene.png'],
      ['json', 'font-mesh.json'],
    ]) {
      const event = page.waitForEvent('download');
      await page.locator(`#${button}`).click();
      const download = await event;
      assert.equal(download.suggestedFilename(), name);
      const bytes = await readFile(await session.downloadPath(download));
      assert.ok(bytes.length > 100);
      if (button === 'png') {
        assert.equal(bytes.readUInt32BE(16), 900);
        const visible = await page.evaluate(
          async (data) => {
            const bmp = await createImageBitmap(
              new Blob([new Uint8Array(data)], { type: 'image/png' }),
            );
            const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
            ctx.drawImage(bmp, 0, 0);
            const rgba = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
            let n = 0;
            for (let i = 0; i < rgba.length; i += 4)
              if (rgba[i + 2] > 100 && rgba[i + 2] > rgba[i] * 1.3) n++;
            return n;
          },
          [...bytes],
        );
        assert.ok(visible > 1000, 'Downloaded PNG has rendered pixels after idle');
      } else {
        const json = JSON.parse(bytes.toString());
        assert.ok(json.vertices.every(Number.isFinite) && json.vertices.length % 18 === 0);
      }
    }
    await page
      .locator('#file')
      .setInputFiles({ name: 'bad.ttf', mimeType: 'font/ttf', buffer: Buffer.from('not-a-font') });
    await ready();
    assert.equal(await page.locator('#status').getAttribute('data-state'), 'error');
    await page.locator('#file').setInputFiles({
      name: 'compressed.woff2',
      mimeType: 'font/woff2',
      buffer: Buffer.from('wOF2unsupported'),
    });
    await ready();
    assert.match(await page.locator('#status').textContent(), /WOFF2/);
    await load('/usr/share/fonts/truetype/noto/NotoSansMono-Regular.ttf');
    await change('text', '');
    assert.equal(JSON.parse(await page.locator('#status').getAttribute('data-stats')).triangles, 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
    assert.equal(await page.locator('#gpu').getAttribute('data-lost'), null);
    const assets = [];
    for (const name of await readdir(`${root}dist/assets`)) {
      if (name.endsWith('.js')) {
        const bytes = await readFile(`${root}dist/assets/${name}`);
        assets.push({
          name,
          bytes: (await stat(`${root}dist/assets/${name}`)).size,
          gzipBytes: gzipSync(bytes).length,
        });
      }
    }
    await writeFile(
      `${root}results.json`,
      `${JSON.stringify(
        {
          date: '2026-11-29',
          scope: 'isolated native NVIDIA font outline spike',
          rows,
          hole,
          assets,
          networkWrites: writes.length,
        },
        null,
        2,
      )}\n`,
    );
    console.log(JSON.stringify({ rows, hole, assets }));
    console.log(
      'PASS local fonts: TTF/CFF, parser comparison, GPU hole, extrusion, downloads, malformed/recovery, empty text, no uploads',
    );
  },
  () =>
    withCleanup(
      async () => session?.close(),
      () => server.close(),
    ),
);
