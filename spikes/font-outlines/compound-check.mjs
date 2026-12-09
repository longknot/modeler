import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from '../../node_modules/vite/dist/node/index.js';
import { launchTestBrowser, withCleanup } from '../../scripts/browser-session.mjs';
const root = new URL('./', import.meta.url).pathname;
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
    const context = await session.browser.newContext({ viewport: { width: 1200, height: 1300 } });
    await session.prepareContext(context);
    const page = await context.newPage();
    const errors = [];
    let writes = 0;
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (r.method() !== 'GET') writes++;
    });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`);
    await page.waitForFunction(() => document.querySelector('#status').dataset.state === 'empty');
    const ready = async () => {
      await page.waitForFunction(
        () => ['error', 'ready'].includes(document.querySelector('#status').dataset.state),
        undefined,
        { timeout: 25000 },
      );
      assert.equal(
        await page.locator('#status').getAttribute('data-state'),
        'ready',
        await page.locator('#status').textContent(),
      );
      return JSON.parse(await page.locator('#status').getAttribute('data-stats'));
    };
    const change = async (id, value) => {
      const revision = Number((await page.locator('#status').getAttribute('data-revision')) ?? 0);
      await page.locator(`#${id}`).evaluate((e, v) => {
        e.value = v;
        e.dispatchEvent(new Event('input'));
      }, value);
      await page.waitForFunction(
        (r) => Number(document.querySelector('#status').dataset.revision) > r,
        revision,
      );
      return ready();
    };
    for (const source of ['hollow', 'islands', 'legacy']) {
      const s = await change('source', source);
      assert.ok(s.triangles > 0);
      assert.equal(s.legacy, source === 'legacy');
      assert.equal(s.contours, source === 'legacy' ? 1 : 2);
      rows.push({ source, ...s });
    }
    await page.locator('#source').evaluate((e) => {
      e.value = 'font';
      e.dispatchEvent(new Event('input'));
    });
    await page.waitForFunction(() => document.querySelector('#status').dataset.state === 'empty');
    assert.equal(await page.locator('#status').getAttribute('data-stats'), null);
    await page.locator('#file').setInputFiles({
      name: 'NotoSansMono.ttf',
      mimeType: 'font/ttf',
      buffer: await readFile('/usr/share/fonts/truetype/noto/NotoSansMono-Regular.ttf'),
    });
    await ready();
    for (const [char, holes, contours] of [
      ['O', 1, 2],
      ['B', 2, 3],
      ['i', 0, 2],
    ]) {
      await change('text', char);
      for (const mode of ['straight', 'twist', 'taper', 'bend']) {
        const s = await change('sweep', mode);
        assert.equal(s.holes, holes);
        assert.equal(s.contours, contours);
        assert.equal(s.frames, mode === 'straight' ? 2 : 9);
        assert.ok(s.sideTriangles > 0 && s.capTriangles > 0);
        rows.push({ character: char, ...s });
        await page.locator('#gpu').screenshot({ path: `/tmp/compound-${char}-${mode}.png` });
      }
    }
    await change('text', 'O');
    await change('sweep', 'straight');
    await change('depth', '0');
    const png = await page.locator('#gpu').screenshot();
    const hole = await page.evaluate(
      async (bytes) => {
        const bmp = await createImageBitmap(
          new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
        );
        const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
        ctx.drawImage(bmp, 0, 0);
        const rgba = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
        let minx = bmp.width;
        let maxx = 0;
        let miny = bmp.height;
        let maxy = 0;
        let count = 0;
        for (let y = 0; y < bmp.height; y++)
          for (let x = 0; x < bmp.width; x++) {
            const i = (y * bmp.width + x) * 4;
            if (rgba[i + 2] > 100 && rgba[i + 2] > rgba[i] * 1.3) {
              count++;
              minx = Math.min(x, minx);
              maxx = Math.max(x, maxx);
              miny = Math.min(y, miny);
              maxy = Math.max(y, maxy);
            }
          }
        const center =
          (Math.floor((miny + maxy) / 2) * bmp.width + Math.floor((minx + maxx) / 2)) * 4;
        return { count, blue: rgba[center + 2] };
      },
      [...png],
    );
    assert.ok(hole.count > 1000 && hole.blue < 70);
    await change('depth', '1.5');
    await change('sweep', 'twist');
    await page.locator('#angle').evaluate((e) => {
      e.value = '.4';
      e.dispatchEvent(new Event('input'));
    });
    await page.screenshot({ path: '/tmp/compound-profile-spike.png', fullPage: true });
    const pending = page.waitForEvent('download');
    await page.locator('#json').click();
    const bytes = await readFile(await session.downloadPath(await pending));
    const json = JSON.parse(bytes.toString());
    assert.ok(json.vertices.every(Number.isFinite));
    assert.ok(json.vertices.length > 100);
    assert.deepEqual(errors, []);
    assert.equal(writes, 0);
    assert.equal(await page.locator('#gpu').getAttribute('data-lost'), null);
    await writeFile(
      `${root}compound-results.json`,
      `${JSON.stringify({ date: '2026-11-29', rows, hole, networkWrites: writes }, null, 2)}\n`,
    );
    console.log(
      'PASS compound profiles: authored/legacy +O/B/i through straight/twist/taper/bend, caps/holes, mesh export, no uploads',
    );
  },
  () =>
    withCleanup(
      async () => session?.close(),
      () => server.close(),
    ),
);
