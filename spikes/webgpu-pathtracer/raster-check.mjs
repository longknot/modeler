import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrowser } from './browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}?width=64`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  const render = (p) => page.evaluate((p) => window.spike.render(p), p);
  const read = () => page.evaluate(() => window.spike.readRadiance());
  assert.equal((await page.evaluate(() => window.spike.stats())).rasterBatch, 'triangles');
  await render({
    shadowMode: 'raster-map',
    rasterBatch: 'hits',
    samples: 1,
    bounces: 1,
    cameraSamples: 1,
  });
  assert.equal((await page.evaluate(() => window.spike.stats())).mapProjection, 'raster-hits');
  const fixtures = await page.evaluate(async () => {
    const { checkRasterMaps } = await import('/spikes/webgpu-pathtracer/raster-fixtures.ts');
    return [
      ...(await checkRasterMaps(4)),
      ...(await checkRasterMaps(6)),
      ...(await checkRasterMaps(8)),
    ];
  });
  assert.equal(fixtures.length, 168);
  const source = readFileSync(new URL('./raster-map.wgsl', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /intersectTriangle|intersectScene|coveredByProjection|sampleLight/);
  const initial = await page.evaluate(() => window.spike.stats());
  assert.equal(initial.mapSize, 8);
  assert.equal(initial.mapActiveCells, 52);
  const scalar = await read();
  const hitMap = await page.evaluate(() => window.spike.readOcclusionMap(32, 24));
  assert.equal(hitMap.activeCells, 52);
  assert.equal(hitMap.active.filter(Boolean).length, 52);
  assert.equal(hitMap.cells.length, 64);
  await page.selectOption('#raster-batch', 'triangles');
  await page.evaluate(() => window.spike.idle());
  assert.deepEqual(await read(), scalar);
  const teams = await page.evaluate(() => window.spike.stats());
  assert.equal(teams.mapProjection, 'raster-triangles');
  assert.equal(teams.mapBuilds, initial.mapBuilds + 1);
  assert.equal(teams.mapCacheBytes, initial.mapCacheBytes);
  assert.equal(teams.uploads, initial.uploads);
  assert.equal(await page.locator('#map-triangle-batch').isDisabled(), true);
  await page.locator('#map-inspect').click();
  await page.waitForFunction(() => document.querySelector('#map-info').textContent.includes('/52'));
  await render({ cameraSamples: 4, shadowSamples: 2, samples: 2, bounces: 3 });
  const multi = await read();
  const maps = await page.evaluate(
    async () =>
      await Promise.all([0, 1, 2, 3].map((c) => window.spike.readOcclusionMap(32, 24, c))),
  );
  await render({ rasterBatch: 'hits' });
  assert.deepEqual(await read(), multi);
  assert.deepEqual(
    await page.evaluate(
      async () =>
        await Promise.all(
          [0, 1, 2, 3].map(async (c) => (await window.spike.readOcclusionMap(32, 24, c)).bits),
        ),
    ),
    maps.map((m) => m.bits),
  );
  const cache = await page.evaluate(() => window.spike.stats());
  const reuse = await render({ samples: 4, bounces: 1, gpuTiming: false });
  assert.equal(reuse.mapDispatches, cache.mapDispatches);
  assert.equal(reuse.mapPreparation.reused, true);
  const valid = await page.evaluate(() => window.spike.stats());
  for (const rasterBatch of ['bad', 8, null, undefined])
    await assert.rejects(render({ rasterBatch }), /Raster batching/);
  assert.deepEqual(await page.evaluate(() => window.spike.stats()), valid);
  await render({ mapBatching: false, samples: 2, bounces: 3 });
  assert.deepEqual(await read(), multi);
  await render({ mapBatching: true, gpuTiming: true });
  assert.deepEqual(await read(), multi);
  await render({ cameraSamples: 1, shadowSamples: 1, samples: 1, bounces: 1 });
  assert.deepEqual(await read(), scalar);
  await render({ shadowMode: 'occlusion-map' });
  const angular = await read();
  await render({ shadowMode: 'raster-map' });
  assert.deepEqual(await read(), scalar);
  await render({ shadowMode: 'occlusion-map' });
  assert.deepEqual(await read(), angular);
  for (const fallback of [
    { shadowMode: 'rays' },
    { shadowMode: 'raster-map', lightRadius: 0 },
    { lightRadius: 0.5, shadows: false },
  ]) {
    await render({ ...fallback, rasterBatch: 'hits' });
    const ref = await read();
    await render({ rasterBatch: 'triangles' });
    assert.deepEqual(await read(), ref);
    assert.equal(await page.locator('#raster-batch').isDisabled(), true);
  }
  await render({ shadowMode: 'raster-map', lightRadius: 0.5, shadows: true, seed: 91 });
  const seeded = await read();
  await page.evaluate(async () => {
    await window.spike.setResolution(128);
    await window.spike.idle();
    await window.spike.setResolution(64);
    await window.spike.idle();
  });
  assert.deepEqual(await read(), seeded);
  await page.evaluate(async () => {
    await window.spike.selectScene('tendrils-preview');
    await window.spike.idle();
  });
  assert.ok((await read()).every(Number.isFinite));
  const interrupted = await page.evaluate(async () => {
    const before = window.spike.stats();
    const old = window.spike.render({ rasterBatch: 'hits', shadowSamples: 16 });
    const deadline = Date.now() + 30000;
    while (window.spike.stats().mapDispatches === before.mapDispatches) {
      if (Date.now() > deadline) throw Error('No raster work submitted');
      await new Promise((r) => setTimeout(r, 2));
    }
    await Promise.all([old, window.spike.render({ rasterBatch: 'triangles', shadowSamples: 1 })]);
    return { before, after: window.spike.stats() };
  });
  assert.equal(interrupted.after.mapBuilds, interrupted.before.mapBuilds + 1);
  assert.equal(interrupted.after.mapProjection, 'raster-triangles');
  const stopped = await page.evaluate(async () => {
    const pending = window.spike.render({ rasterBatch: 'hits', shadowSamples: 16 });
    window.spike.dispose();
    try {
      await pending;
      return 'unexpected';
    } catch (e) {
      return String(e);
    }
  });
  assert.match(stopped, /Experiment unavailable/);
  const untimed = await browser.newPage();
  await untimed.goto(`${url}?width=64&timing=off`);
  await untimed.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  const noFeature = await untimed.evaluate(async () => {
    const stats = await window.spike.render({ shadowMode: 'raster-map', samples: 1 });
    const finite = (await window.spike.readRadiance()).every(Number.isFinite);
    const pending = window.spike.render({ mapSize: 4 });
    window.spike.dispose();
    let stopped;
    try {
      await pending;
      stopped = 'unexpected';
    } catch (error) {
      stopped = String(error);
    }
    return { stats, finite, stopped };
  });
  assert.equal(noFeature.stats.timings.supported, false);
  assert.equal(noFeature.finite, true);
  assert.match(noFeature.stopped, /Experiment unavailable/);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      result: 'PASS',
      fixtures,
      initial,
      teams,
      noFeature,
      checks: [
        'circle masks and independent flat-cutoff ray references',
        'row spans, clipping, union, early exit and approximation witness',
        'strategy/image/mask and mode round trips',
        'controls, cache reuse, budgets, validation and geometry retention',
        'batching/profiling/fallback/no-feature modes',
        'resize, seed, scene, cancellation and disposal',
      ],
    }),
  );
});
