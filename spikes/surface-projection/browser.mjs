import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { launchTestBrowser } from '../../scripts/browser-session.mjs';

test('[PROJ-S006] offline projection modes, guide toggle and orbit', async (t) => {
  const session = await launchTestBrowser();
  t.after(() => session.close());
  const html = await readFile(
    new URL('../../../outputs/surface-projection.html', import.meta.url),
    'utf8',
  );
  // Check the baked world coordinates independently of the orbit camera.
  const data = JSON.parse(html.match(/^const data = (.*);$/m)[1]);
  assert.ok(Math.abs(data.down.sites[5][1][1] + 0.2) < 1e-5);
  assert.ok(Math.abs(data.up.sites[1][1][1] - 1.55) < 1e-5);
  assert.ok(Math.abs(data.nearest.sites[0][1][0] + 4.25) < 1e-5);
  for (const { sites, markers } of [data.down, data.up, data.nearest]) {
    const hits = sites.filter(([, p]) => p);
    const bytes = Buffer.from(markers, 'base64');
    const vertices = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
    const stride = vertices.length / hits.length;
    assert.ok(stride > 0 && stride % 12 === 0);
    for (let i = 0; i < vertices.length; i += 4) {
      const [x, y, z] = hits[Math.floor(i / stride)][1];
      const radius = Math.hypot(vertices[i] - x, vertices[i + 1] - y, vertices[i + 2] - z);
      assert.ok(Math.abs(radius - 0.115) < 1e-5);
    }
  }
  const page = await session.browser.newPage({ viewport: { width: 1080, height: 720 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.route('**/*', (r) => {
    if (r.request().url() === 'https://projection.test/')
      return r.fulfill({ contentType: 'text/html', body: html });
    errors.push(r.request().url());
    return r.abort();
  });
  await page.goto('https://projection.test/');
  const photo = () => page.locator('canvas').screenshot();
  const frames = [];
  for (const [id, count] of [
    ['down', 7],
    ['up', 6],
    ['nearest', 11],
  ]) {
    await page.click(`#${id}`);
    assert.equal(await page.locator('output').innerText(), `${count} / 11 hits`);
    frames.push(await photo());
    await page.screenshot({ path: `/tmp/projection-${id}.png` });
  }
  assert.ok(!frames[0].equals(frames[1]) && !frames[1].equals(frames[2]));
  await page.click('#guides');
  const bare = await photo();
  assert.ok(!bare.equals(frames[2]));
  await page.mouse.move(520, 360);
  await page.mouse.down();
  await page.mouse.move(740, 480, { steps: 5 });
  await page.mouse.up();
  assert.ok(!bare.equals(await photo()));
  await page.setViewportSize({ width: 390, height: 700 });
  await page.screenshot({ path: '/tmp/projection-mobile.png' });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
});
