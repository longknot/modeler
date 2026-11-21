import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}?width=64`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  const fixtures = await page.evaluate(async () => {
    const { checkProjectedMaps } = await import('/spikes/webgpu-pathtracer/map-fixtures.ts');
    return [await checkProjectedMaps(4), await checkProjectedMaps(6), await checkProjectedMaps(8)];
  });
  assert.ok(fixtures.every((rows) => rows.length === 28));
  const thin = fixtures.map((rows) =>
    rows.find((row) => row.fixture === 'thin blocker' && row.mode === 'bvh'),
  );
  assert.equal(thin[0].blocked, 0);
  assert.ok(thin[2].blocked > 0);
  const render = (s) => page.evaluate((s) => window.spike.render(s), s);
  const read = () => page.evaluate(() => window.spike.readRadiance());
  await render({ samples: 1, bounces: 1, cameraSamples: 1, shadowMode: 'occlusion-map' });
  const eight = await read();
  const before = await page.evaluate(() => window.spike.stats());
  await page.selectOption('#map-size', '4');
  await page.evaluate(() => window.spike.idle());
  const four = await page.evaluate(() => window.spike.stats());
  const map = await page.evaluate(() => window.spike.readOcclusionMap(32, 24));
  assert.equal(four.mapSize, 4);
  assert.equal(map.size, 4);
  assert.equal(map.cells.length, 16);
  assert.equal(four.mapBuilds, before.mapBuilds + 1);
  assert.equal(four.uploads, before.uploads);
  assert.equal(four.bvhBuilds, before.bvhBuilds);
  assert.equal(four.mapCells, 16);
  assert.equal(four.mapCacheBytes, before.mapCacheBytes, 'same fixed-size hit/result storage');
  assert.equal(map.bits[1], 0);
  assert.equal(map.bits[0] >>> 16, 0);
  await page.locator('#map-inspect').click();
  await page.waitForFunction(() => document.querySelector('#map-info').textContent.includes('4×4'));
  assert.deepEqual(await page.locator('#map-canvas').evaluate((c) => [c.width, c.height]), [4, 4]);
  await page.selectOption('#map-size', '6');
  await page.evaluate(() => window.spike.idle());
  const six = await page.evaluate(() => window.spike.stats());
  const sixMap = await page.evaluate(() => window.spike.readOcclusionMap(32, 24));
  assert.equal(six.mapSize, 6);
  assert.equal(six.mapCells, 36);
  assert.equal(sixMap.size, 6);
  assert.equal(sixMap.cells.length, 36);
  assert.equal(sixMap.bits[1] >>> 4, 0, '6x6 upper 28 bits are clear');
  assert.equal(six.mapCacheBytes, four.mapCacheBytes);
  assert.equal(six.mapBuilds, four.mapBuilds + 1);
  assert.equal(six.uploads, before.uploads);
  assert.equal(six.bvhBuilds, before.bvhBuilds);
  await page.locator('#map-inspect').click();
  await page.waitForFunction(() => document.querySelector('#map-info').textContent.includes('6×6'));
  assert.deepEqual(await page.locator('#map-canvas').evaluate((c) => [c.width, c.height]), [6, 6]);
  await render({ mapSize: 4 });
  const small = await read();
  const smallStats = await page.evaluate(() => window.spike.stats());
  await render({ samples: 8 });
  assert.equal(
    (await page.evaluate(() => window.spike.stats())).mapDispatches,
    smallStats.mapDispatches,
  );
  const difference = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);
  assert.ok(difference(small, await read()) < 2e-5);
  const valid = await page.evaluate(() => window.spike.stats());
  for (const mapSize of [0, 2, 16, 4.5, '4', Number.NaN])
    await assert.rejects(render({ mapSize }), /Map size/);
  assert.deepEqual(await page.evaluate(() => window.spike.stats()), valid);
  await render({ mapSize: 8, samples: 1 });
  assert.deepEqual(await read(), eight, '8x8 sample sequence and image survive round trip');
  await render({ mapSize: 6, cameraSamples: 4, shadowSamples: 2, bounces: 3, samples: 2 });
  const multi = await read();
  const maps = await page.evaluate(
    async () =>
      await Promise.all([0, 1, 2, 3].map((c) => window.spike.readOcclusionMap(32, 24, c))),
  );
  assert.ok(maps.every((m) => m.size === 6 && m.cells.length === 36));
  await render({ mapBatching: false });
  assert.deepEqual(await read(), multi, '6x6 batch reference is exact');
  await render({ mapBatching: true, gpuTiming: false });
  assert.deepEqual(await read(), multi, 'profiling does not alter 6x6 output');
  await render({ gpuTiming: true });
  await page.evaluate(async () => {
    await window.spike.setResolution(128);
    await window.spike.idle();
    await window.spike.setResolution(64);
    await window.spike.idle();
  });
  assert.deepEqual(
    await read(),
    multi,
    '6x6 camera caches rebuild deterministically after resizing',
  );
  for (const fallback of [
    { lightRadius: 0, shadows: true },
    { lightRadius: 0.5, shadows: false },
  ]) {
    await render({ ...fallback, mapSize: 6, samples: 1, bounces: 1 });
    const ref = await read();
    assert.equal(await page.locator('#map-size').isDisabled(), true);
    await render({ mapSize: 8 });
    assert.deepEqual(await read(), ref, 'fallback ignores map resolution');
  }
  await render({ mapSize: 6, shadows: true, lightRadius: 0.5, cameraSamples: 1, shadowSamples: 1 });
  await page.evaluate(async () => {
    await window.spike.selectScene('tendrils-preview');
    await window.spike.idle();
  });
  assert.ok((await read()).every(Number.isFinite));
  const interrupted = await page.evaluate(async () => {
    const before = window.spike.stats();
    const old = window.spike.render({ mapSize: 8, shadowSamples: 16 });
    const deadline = Date.now() + 30000;
    while (window.spike.stats().mapDispatches === before.mapDispatches) {
      if (Date.now() > deadline) throw Error('No map-size work submitted');
      await new Promise((r) => setTimeout(r, 2));
    }
    const current = window.spike.render({ mapSize: 6, shadowSamples: 1 });
    await Promise.all([old, current]);
    return { before, after: window.spike.stats() };
  });
  assert.equal(interrupted.after.mapSize, 6);
  assert.equal(interrupted.after.mapBuilds, interrupted.before.mapBuilds + 1);
  assert.equal(interrupted.after.completedSamples, 1);
  await page.screenshot({ path: '/tmp/modeler-map-size.png', fullPage: true });
  const stopped = await page.evaluate(async () => {
    const pending = window.spike.render({ mapSize: 8, shadowSamples: 16 });
    window.spike.dispose();
    try {
      await pending;
      return 'unexpected';
    } catch (error) {
      return String(error);
    }
  });
  assert.match(stopped, /Experiment unavailable/);
  const untimed = await browser.newPage();
  await untimed.goto(`${url}?width=64&timing=off`);
  await untimed.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  const unprofiled = await untimed.evaluate(async () => {
    const stats = await window.spike.render({
      mapSize: 6,
      shadowMode: 'occlusion-map',
      samples: 1,
    });
    const pixels = await window.spike.readRadiance();
    window.spike.dispose();
    return { stats, finite: pixels.every(Number.isFinite) };
  });
  assert.equal(unprofiled.stats.timings.supported, false);
  assert.equal(unprofiled.finite, true);
  assert.equal(unprofiled.stats.mapCells, 36);
  await untimed.close();
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      result: 'PASS',
      fixtures,
      six,
      sixMap,
      interrupted,
      checks: [
        'per-size visibility and RGB references',
        'thin-blocker quality witness',
        'selector and sized inspector',
        'cache reuse, invalidation and 8x8 round trip',
        'camera/shadow budgets and reference batching',
        'profiling and feature-disabled rendering',
        'resize and scene replacement',
        'fallback and invalid-size atomicity',
        'interruption and disposal',
      ],
      before,
      four,
      map,
      eightEnergy: eight.reduce((s, v) => s + v, 0),
    }),
  );
});
