import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}?width=64`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  assert.equal((await page.evaluate(() => window.spike.stats())).mapTriangleBatch, 8);
  assert.equal(await page.locator('#map-triangle-batch').inputValue(), '8');
  const render = (patch) => page.evaluate((patch) => window.spike.render(patch), patch);
  const read = () => page.evaluate(() => window.spike.readRadiance());
  assert.equal((await render({ mapTriangleBatch: 1 })).mapTriangleBatch, 1);
  await assert.rejects(render({ mapTriangleBatch: 2 }), /Triangle batch/);
  const fixtures = await page.evaluate(async () => {
    const { checkProjectedMaps } = await import('/spikes/webgpu-pathtracer/map-fixtures.ts');
    const rows = [];
    for (const size of [4, 6, 8]) {
      for (const batch of [1, 4, 8]) rows.push(...(await checkProjectedMaps(size, batch)));
    }
    return rows;
  });
  assert.equal(fixtures.length, 252);
  for (const size of [4, 6, 8]) {
    for (const mode of ['bvh', 'brute-force']) {
      const full = fixtures.filter(
        (r) => r.size === size && r.mode === mode && r.fixture === 'early exit batch',
      );
      assert.equal(full.length, 3);
      const scalar = full.find((r) => r.batch === 1);
      for (const row of full) {
        assert.equal(row.blocked, size * size);
        assert.ok(row.candidates <= scalar.candidates + row.batch - 1);
        assert.ok(row.candidates < 19, 'full maps skip the remaining candidates');
        if (row.batch > 1) assert.ok(row.candidates > scalar.candidates, 'actual batching witness');
      }
    }
  }
  await render({
    shadowMode: 'occlusion-map',
    samples: 2,
    bounces: 3,
    cameraSamples: 4,
    shadowSamples: 2,
    mapTriangleBatch: 1,
  });
  const scalar = await read();
  const before = await page.evaluate(() => window.spike.stats());
  const masks = await page.evaluate(
    async () =>
      await Promise.all(
        [0, 1, 2, 3].map(async (c) => (await window.spike.readOcclusionMap(32, 24, c)).bits),
      ),
  );
  for (const batch of [4, 8, 1]) {
    await page.selectOption('#map-triangle-batch', String(batch));
    await page.evaluate(() => window.spike.idle());
    const stats = await page.evaluate(() => window.spike.stats());
    assert.equal(stats.mapTriangleBatch, batch);
    assert.equal(stats.uploads, before.uploads);
    assert.equal(stats.bvhBuilds, before.bvhBuilds);
    assert.equal(stats.mapCacheBytes, before.mapCacheBytes);
    assert.equal(stats.mapSize, 8);
    assert.deepEqual(await read(), scalar, `batch${batch} radiance equals scalar`);
    const current = await page.evaluate(
      async () =>
        await Promise.all(
          [0, 1, 2, 3].map(async (c) => (await window.spike.readOcclusionMap(32, 24, c)).bits),
        ),
    );
    assert.deepEqual(current, masks);
  }
  const batched = await render({ mapTriangleBatch: 8 });
  const reused = await render({ samples: 4, gpuTiming: false, mapBatching: false });
  // Submission batching intentionally rebuilds; changing only path/profiling budgets reuses.
  assert.equal(reused.mapBuilds, batched.mapBuilds + 1);
  const reuse = await render({ samples: 8, bounces: 1, gpuTiming: true });
  assert.equal(reuse.mapDispatches, reused.mapDispatches);
  assert.equal(reuse.mapPreparation.reused, true);
  const valid = await page.evaluate(() => window.spike.stats());
  for (const value of [0, 2, 16, 4.5, '4', null, Number.NaN])
    await assert.rejects(render({ mapTriangleBatch: value }), /Triangle batch/);
  assert.deepEqual(await page.evaluate(() => window.spike.stats()), valid);
  for (const fallback of [
    { shadowMode: 'rays' },
    { shadowMode: 'occlusion-map', lightRadius: 0 },
    { lightRadius: 0.5, shadows: false },
  ]) {
    await render({ ...fallback, samples: 1, mapTriangleBatch: 1 });
    const ref = await read();
    await render({ mapTriangleBatch: 8 });
    assert.deepEqual(await read(), ref);
    assert.equal(await page.locator('#map-triangle-batch').isDisabled(), true);
  }
  await render({
    shadowMode: 'occlusion-map',
    shadows: true,
    lightRadius: 0.5,
    mapTriangleBatch: 4,
    cameraSamples: 1,
    shadowSamples: 1,
    seed: 91,
  });
  const small = await read();
  await page.evaluate(async () => {
    await window.spike.setResolution(128);
    await window.spike.idle();
    await window.spike.setResolution(64);
    await window.spike.idle();
  });
  assert.deepEqual(await read(), small);
  await page.evaluate(async () => {
    await window.spike.selectScene('tendrils-preview');
    await window.spike.idle();
  });
  const mesh = await read();
  await render({ mapTriangleBatch: 1 });
  assert.deepEqual(await read(), mesh);
  const interrupted = await page.evaluate(async () => {
    const before = window.spike.stats();
    const pending = window.spike.render({ mapTriangleBatch: 8, shadowSamples: 16 });
    const deadline = Date.now() + 30000;
    while (window.spike.stats().mapDispatches === before.mapDispatches) {
      if (Date.now() > deadline) throw Error('No triangle-batch work submitted');
      await new Promise((r) => setTimeout(r, 2));
    }
    const current = window.spike.render({ mapTriangleBatch: 4, shadowSamples: 1 });
    await Promise.all([pending, current]);
    return { before, after: window.spike.stats() };
  });
  assert.equal(interrupted.after.mapTriangleBatch, 4);
  assert.equal(interrupted.after.mapBuilds, interrupted.before.mapBuilds + 1);
  assert.equal(interrupted.after.completedSamples, 1);
  const stopped = await page.evaluate(async () => {
    const pending = window.spike.render({ mapTriangleBatch: 8, shadowSamples: 16 });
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
      shadowMode: 'occlusion-map',
      mapTriangleBatch: 8,
      samples: 1,
    });
    const finite = (await window.spike.readRadiance()).every(Number.isFinite);
    window.spike.dispose();
    return { stats, finite };
  });
  assert.equal(unprofiled.stats.timings.supported, false);
  assert.equal(unprofiled.finite, true);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      result: 'PASS',
      fixtureCases: fixtures.length,
      fixtures,
      unprofiled,
      checks: [
        'scalar/batch/reference visibility and lighting',
        'partial final batches and bounded early exit',
        'UI, cache invalidation/reuse and geometry retention',
        'camera/shadow budgets and seed determinism',
        'profiling, scheduling and no-timestamp modes',
        'invalid settings and fallbacks',
        'resize, scene replacement, cancellation and disposal',
      ],
    }),
  );
});
