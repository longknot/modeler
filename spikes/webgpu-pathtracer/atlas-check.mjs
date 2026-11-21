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
  const initial = await render({
    shadowMode: 'atlas-map',
    samples: 1,
    bounces: 1,
    cameraSamples: 1,
  });
  assert.equal(initial.mapProjection, 'raster-atlas');
  assert.equal(initial.atlasCompaction, false);
  assert.equal(initial.mapActiveCells, 52);
  assert.equal(
    await page.evaluate(() => {
      const snapshot = window.spike.stats();
      snapshot.mapPreparation.atlas.windows = -1;
      return window.spike.stats().mapPreparation.atlas.windows > 0;
    }),
    true,
  );
  const fixtures = await page.evaluate(async () => {
    const { checkAtlasMaps } = await import('/spikes/webgpu-pathtracer/atlas-fixtures.ts');
    const rows = [];
    for (const size of [4, 6, 8])
      for (const quota of [16, 64]) rows.push(...(await checkAtlasMaps(size, quota)));
    return rows;
  });
  assert.equal(fixtures.length, 192);
  for (const row of fixtures.filter((r) => r.fixture === 'streaming tail'))
    assert.ok(row.atlas.windows >= Math.ceil(100 / row.quota));
  const source = ['atlas-map.wgsl', 'atlas-emit.wgsl', 'atlas-pairs.wgsl']
    .map((file) => readFileSync(new URL(file, import.meta.url), 'utf8'))
    .join('\n');
  assert.doesNotMatch(source, /intersectTriangle|intersectScene|coveredByProjection/);
  assert.match(
    readFileSync(new URL('./atlas-fragment.wgsl', import.meta.url), 'utf8'),
    /@fragment/,
  );
  const image = await read();
  await page.locator('#atlas-compaction').check();
  await page.evaluate(() => window.spike.idle());
  assert.equal((await page.evaluate(() => window.spike.stats())).atlasCompaction, true);
  assert.deepEqual(await read(), image);
  const before = await page.evaluate(() => window.spike.stats());
  await page.selectOption('#atlas-candidates', '16');
  await page.evaluate(() => window.spike.idle());
  const small = await page.evaluate(() => window.spike.stats());
  assert.equal(small.atlasCandidates, 16);
  assert.equal(small.mapBuilds, before.mapBuilds + 1);
  assert.equal(small.uploads, before.uploads);
  assert.deepEqual(await read(), image);
  assert.equal(await page.locator('#raster-batch').isDisabled(), true);
  assert.equal(await page.locator('#map-batching').isDisabled(), false);
  await page.locator('#map-inspect').click();
  await page.waitForFunction(() => document.querySelector('#map-info').textContent.includes('/52'));
  await render({ cameraSamples: 4, shadowSamples: 2, samples: 2, bounces: 3 });
  const multi = await read();
  await render({ atlasCandidates: 64, gpuTiming: false });
  assert.deepEqual(await read(), multi);
  const cache = await page.evaluate(() => window.spike.stats());
  const reuse = await render({ samples: 4, bounces: 1, gpuTiming: true });
  assert.equal(reuse.mapDispatches, cache.mapDispatches);
  assert.equal(reuse.mapPreparation.atlas, null);
  const valid = await page.evaluate(() => window.spike.stats());
  for (const quota of [0, 8, 128, 16.5, '16', null])
    await assert.rejects(render({ atlasCandidates: quota }), /Atlas candidate/);
  assert.deepEqual(await page.evaluate(() => window.spike.stats()), valid);
  await render({ cameraSamples: 1, shadowSamples: 1, samples: 1, bounces: 1 });
  assert.deepEqual(await read(), image);
  await render({ shadowMode: 'raster-map' });
  const software = await read();
  await render({ shadowMode: 'atlas-map' });
  assert.deepEqual(await read(), image);
  await render({ shadowMode: 'raster-map' });
  assert.deepEqual(await read(), software);
  for (const fallback of [
    { shadowMode: 'rays' },
    { shadowMode: 'atlas-map', lightRadius: 0 },
    { lightRadius: 0.5, shadows: false },
  ]) {
    await render({ ...fallback, atlasCandidates: 16 });
    const ref = await read();
    await render({ atlasCandidates: 64 });
    assert.deepEqual(await read(), ref);
    assert.equal(await page.locator('#atlas-candidates').isDisabled(), true);
    assert.equal(await page.locator('#atlas-compaction').isDisabled(), true);
  }
  await render({ shadowMode: 'atlas-map', shadows: true, lightRadius: 0.5, seed: 91 });
  const seeded = await read();
  await page.evaluate(async () => {
    await window.spike.setResolution(129);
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
    const old = window.spike.render({ atlasCandidates: 16, shadowSamples: 16 });
    const deadline = Date.now() + 30000;
    while (window.spike.stats().mapDispatches === before.mapDispatches) {
      if (Date.now() > deadline) throw Error('No atlas work');
      await new Promise((r) => setTimeout(r, 2));
    }
    await Promise.all([old, window.spike.render({ atlasCandidates: 64, shadowSamples: 1 })]);
    return { before, after: window.spike.stats() };
  });
  assert.equal(interrupted.after.mapBuilds, interrupted.before.mapBuilds + 1);
  const stopped = await page.evaluate(async () => {
    const work = window.spike.render({ shadowSamples: 16 });
    window.spike.dispose();
    try {
      await work;
      return 'unexpected';
    } catch (e) {
      return String(e);
    }
  });
  assert.match(stopped, /Experiment unavailable/);
  const cold = await browser.newPage();
  await cold.goto(`${url}?width=64&timing=off`);
  await cold.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  const unprofiled = await cold.evaluate(async () => {
    const stats = await window.spike.render({ shadowMode: 'atlas-map', samples: 1 });
    const finite = (await window.spike.readRadiance()).every(Number.isFinite);
    const pending = window.spike.render({ mapSize: 4 });
    window.spike.dispose();
    try {
      await pending;
      return { stats, finite, stopped: false };
    } catch {
      return { stats, finite, stopped: true };
    }
  });
  assert.equal(unprofiled.stats.timings.supported, false);
  assert.equal(unprofiled.finite, true);
  assert.equal(unprofiled.stopped, true);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      result: 'PASS',
      fixtures,
      initial,
      small,
      unprofiled,
      checks: [
        'GPU indirect raster and independent masks/lighting',
        'streaming, fans, tile isolation and bounded memory',
        'quota/mode/mask/image round trips',
        'camera/shadow/diffuse caches and geometry retention',
        'validation, profiling and fallbacks',
        'partial chunks, seed, scene, cancellation and first-use disposal',
      ],
    }),
  );
});
