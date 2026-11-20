import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}?width=64`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  await page.evaluate(() =>
    window.spike.render({ samples: 1, bounces: 1, cameraSamples: 1, mapBatching: false }),
  );
  const fixtures = await page.evaluate(async () => {
    const { checkProjectedMaps } = await import('/spikes/webgpu-pathtracer/map-fixtures.ts');
    return await checkProjectedMaps();
  });
  assert.equal(fixtures.length, 24);
  const render = (settings) => page.evaluate((settings) => window.spike.render(settings), settings);
  const read = () => page.evaluate(() => window.spike.readRadiance());
  const difference = (a, b) => a.reduce((max, v, i) => Math.max(max, Math.abs(v - b[i])), 0);
  const energy = (pixels) => pixels.reduce((sum, value, i) => sum + (i % 4 === 3 ? 0 : value), 0);
  await render({ samples: 32 });
  const rayReference = await read();
  await render({ samples: 1 });
  const before = await page.evaluate(() => window.spike.stats());
  await assert.rejects(
    page.evaluate(() => window.spike.readOcclusionMap(0, 0)),
    /Enable/,
  );
  await page.selectOption('#shadow-mode', 'occlusion-map');
  await page.evaluate(() => window.spike.idle());
  const mapped = await page.evaluate(() => window.spike.stats());
  assert.equal(mapped.shadowMode, 'occlusion-map');
  assert.equal(mapped.mapActive, true);
  assert.equal(mapped.uploads, before.uploads);
  assert.equal(mapped.bvhBuilds, before.bvhBuilds);
  if (mapped.timings.enabled) {
    assert.equal(mapped.mapPreparation.passes, 1);
    assert.equal(mapped.mapPreparation.projection.meanMs >= 0, true);
    assert.equal(mapped.timings.measuredMapSamples, 0);
    assert.ok(mapped.timings.mapCombine);
    assert.ok(
      mapped.timings.gpuSpan.totalMs >=
        mapped.timings.compute.totalMs + mapped.timings.mapCombine.totalMs,
    );
  }
  const image = await read();
  const energyRatio = energy(image) / energy(rayReference);
  assert.ok(
    energyRatio > 0.9 && energyRatio < 1.1,
    `primary direct lighting deferred/combined once: energy ratio ${energyRatio}`,
  );
  assert.ok(image.every(Number.isFinite));
  assert.ok(
    image.some((v, i) => i % 4 !== 3 && v > 0.01),
    'map image is illuminated',
  );
  await render({ samples: 1 });
  assert.ok(difference(image, await read()) <= 1e-6, 'map restart deterministic');
  const cached = await page.evaluate(() => window.spike.stats());
  await render({ samples: 8 });
  const reused = await page.evaluate(() => window.spike.stats());
  assert.equal(reused.mapBuilds, cached.mapBuilds, 'diffuse samples reuse completed maps');
  assert.equal(reused.mapPasses, cached.mapPasses, 'no projection for extra diffuse samples');
  assert.equal(reused.mapPreparation.passes, 0, 'reuse reports zero new map passes');
  assert.equal(reused.mapPreparation.reused, true);
  assert.ok(difference(image, await read()) < 2e-5, 'direct-only RGB independent of diffuse count');
  assert.equal(
    reused.mapDispatches,
    cached.mapDispatches,
    'no actual projection dispatches on reuse',
  );
  await render({ samples: 1, shadowSamples: 2 });
  const refined = await page.evaluate(() => window.spike.stats());
  assert.equal(refined.mapPasses, reused.mapPasses + 2, 'independent shadow budget');
  assert.equal(refined.mapPreparation.passes, 2);
  assert.equal(refined.mapBuilds, reused.mapBuilds + 1);
  await render({ shadowSamples: 1 });
  assert.ok(difference(image, await read()) <= 1e-6, 'rebuild deterministic');
  const center = await page.evaluate(() => window.spike.readOcclusionMap(32, 24));
  assert.equal(center.cells.length, 64);
  assert.equal(center.size, 8);
  assert.equal(center.shadowPass, 1);
  assert.equal(center.cacheGeneration, refined.mapBuilds + 1);
  await page.locator('#map-inspect').click();
  await page.waitForFunction(() =>
    /revision/.test(document.querySelector('#map-info').textContent),
  );
  assert.equal(await page.locator('#map-inspector').isVisible(), true);
  await page.locator('#canvas').scrollIntoViewIfNeeded();
  const rect = await page.locator('#canvas').boundingBox();
  await page.keyboard.down('Shift');
  await page.mouse.click(rect.x + rect.width * (16.5 / 64), rect.y + rect.height * (12.5 / 48));
  await page.keyboard.up('Shift');
  await page.waitForFunction(() =>
    document.querySelector('#map-info').textContent.includes('(16, 12)'),
  );
  await page.screenshot({ path: '/tmp/modeler-occlusion-map.png', fullPage: true });
  const changedInspection = await page.evaluate(async () => {
    const pending = window.spike.readOcclusionMap(32, 24);
    window.spike.orbit(0.02, 0);
    try {
      await pending;
      return 'unexpected completion';
    } catch (error) {
      return String(error);
    }
  });
  assert.match(changedInspection, /changed/);
  await page.evaluate(async () => {
    window.spike.reset();
    await window.spike.idle();
  });
  await assert.rejects(
    page.evaluate(() => window.spike.readOcclusionMap(64, 0)),
    /Invalid/,
  );
  const valid = await page.evaluate(() => window.spike.stats());
  for (const shadowSamples of [0, 17, 1.5, Number.NaN])
    await assert.rejects(render({ shadowSamples }), /Shadow passes/);
  await assert.rejects(render({ shadowMode: 'unknown' }), /Unknown shadow mode/);
  await assert.rejects(render({ traversal: 'brute-force' }), /require BVH/);
  assert.deepEqual(
    await page.evaluate(() => window.spike.stats()),
    valid,
    'invalid settings preserve state',
  );
  const cacheBefore = await page.evaluate(() => window.spike.stats());
  await render({ seed: 8 });
  assert.equal(
    (await page.evaluate(() => window.spike.stats())).mapBuilds,
    cacheBefore.mapBuilds + 1,
  );
  await render({ seed: 7, lightRadius: 0.6 });
  assert.equal(
    (await page.evaluate(() => window.spike.stats())).mapBuilds,
    cacheBefore.mapBuilds + 2,
  );
  await render({ lightRadius: 0 });
  const point = await read();
  assert.equal(await page.evaluate(() => window.spike.stats().mapActive), false);
  await render({ shadowMode: 'rays' });
  assert.ok(difference(point, await read()) <= 1e-6, 'point-light fallback identical');
  await render({ shadowMode: 'occlusion-map', lightRadius: 0.5, shadows: false });
  const unshadowed = await read();
  await render({ shadowMode: 'rays' });
  assert.ok(difference(unshadowed, await read()) <= 1e-6, 'shadows-off fallback identical');
  await render({ shadowMode: 'occlusion-map', shadows: true, bounces: 3, samples: 2 });
  const bounced = await read();
  const bounceCache = await page.evaluate(() => window.spike.stats());
  await render({ samples: 8, bounces: 3 });
  assert.ok(difference(bounced, await read()) > 1e-5, 'diffuse paths continue to refine');
  const bounceRefined = await page.evaluate(() => window.spike.stats());
  assert.equal(bounceRefined.mapDispatches, bounceCache.mapDispatches);
  assert.equal(bounceRefined.mapBuilds, bounceCache.mapBuilds);
  await render({ samples: 2 });
  assert.ok(bounced.every(Number.isFinite), 'map plus secondary bounces finite');
  await render({ samples: 2 });
  assert.ok(difference(bounced, await read()) <= 1e-6);
  if (mapped.timings.supported) {
    await render({ gpuTiming: false });
    assert.ok(difference(bounced, await read()) <= 1e-6, 'profiling does not affect maps');
    await render({ gpuTiming: true });
  }
  await render({ samples: 1, bounces: 1 });
  const original = await read();
  await page.evaluate(async () => {
    window.spike.orbit(0.1, -0.05);
    await window.spike.idle();
  });
  assert.ok(difference(original, await read()) > 1e-3, 'camera updates maps');
  assert.equal(await page.evaluate(() => window.spike.stats().uploads), before.uploads);
  await page.evaluate(async () => {
    window.spike.reset();
    await window.spike.idle();
  });
  assert.ok(difference(original, await read()) <= 1e-6, 'camera reset reproduces maps');
  for (const width of [128, 64]) {
    await page.evaluate(async (width) => {
      await window.spike.setResolution(width);
      await window.spike.idle();
    }, width);
    const pixels = await read();
    assert.equal(pixels.length, width * width * 3);
    assert.ok(pixels.every(Number.isFinite));
  }
  assert.ok(difference(original, await read()) <= 1e-6, 'resize round trip preserves maps/camera');
  await page.evaluate(async () => {
    await window.spike.selectScene('tendrils-preview');
    await window.spike.idle();
  });
  assert.ok((await read()).every(Number.isFinite), 'tendrils preview maps finite');
  await page.evaluate(async () => {
    const old = window.spike.render({ samples: 16 });
    const current = window.spike.render({ samples: 1 });
    await Promise.all([
      old,
      current,
      window.spike.setResolution(128),
      window.spike.setResolution(64),
      window.spike.selectScene('boxes'),
    ]);
    await window.spike.idle();
  });
  const replaced = await page.evaluate(() => window.spike.stats());
  assert.equal(replaced.scene, 'boxes');
  assert.equal(replaced.width, 64);
  assert.equal(replaced.completedSamples, 1);
  const interrupted = await page.evaluate(async () => {
    const before = window.spike.stats();
    const old = window.spike.render({ shadowSamples: 16 });
    while (window.spike.stats().mapDispatches === before.mapDispatches)
      await new Promise((resolve) => setTimeout(resolve, 2));
    window.spike.orbit(0.01, 0);
    const latest = window.spike.render({ shadowSamples: 1 });
    await Promise.all([old, latest]);
    return { before, after: window.spike.stats() };
  });
  assert.equal(
    interrupted.after.mapBuilds,
    interrupted.before.mapBuilds + 1,
    'cancelled setup not published',
  );
  assert.equal(interrupted.after.mapPreparation.passes, 1);
  assert.equal(
    interrupted.after.mapPreparation.submissions,
    4,
    'capture plus three bounded map chunks',
  );
  assert.ok(
    interrupted.after.mapPasses < interrupted.before.mapPasses + 17,
    'obsolete preparation stops early',
  );
  const disposed = await page.evaluate(async () => {
    const pending = window.spike.render({ samples: 16, shadowSamples: 16 });
    window.spike.dispose();
    try {
      await pending;
      return 'unexpected completion';
    } catch (error) {
      return String(error);
    }
  });
  assert.match(disposed, /Experiment unavailable/);
  await page.waitForTimeout(100);
  assert.deepEqual(errors, []);
  assert.equal(await page.locator('#error').textContent(), '');
  const noTiming = await browser.newPage();
  await noTiming.goto(`${url}?width=64&timing=off`);
  await noTiming.waitForFunction(
    () => window.spike || document.querySelector('#error').textContent,
  );
  const untimed = await noTiming.evaluate(async () => {
    const stats = await window.spike.render({
      samples: 2,
      shadowSamples: 1,
      shadowMode: 'occlusion-map',
    });
    const pixels = await window.spike.readRadiance();
    window.spike.dispose();
    return { stats, finite: pixels.every(Number.isFinite) };
  });
  assert.equal(untimed.stats.timings.supported, false);
  assert.equal(untimed.stats.mapPreparation.passes, untimed.stats.cameraSamples);
  assert.equal(untimed.stats.mapPreparation.projection, null);
  assert.equal(untimed.finite, true);
  await noTiming.close();
  console.log(
    JSON.stringify({
      result: 'PASS',
      energyRatio,
      fixtures,
      mapped,
      center,
      replaced,
      checks: [
        'projected/reference masks and lighting',
        'parallel distinct hit maps',
        'cone culling and shared candidates',
        'map selector and inspection',
        'independent shadow and diffuse budgets',
        'direct-only invariance and evolving diffuse paths',
        'cache dispatch witnesses, reuse and invalidation',
        'shift-click and stale-inspection rejection',
        'validation atomicity',
        'exact fallback images',
        'secondary bounces and repeatability',
        'profiling independence',
        'camera and resize reuse',
        'scene replacement',
        'chunked preparation interruption and disposal',
        'map rendering without timestamp-query',
      ],
    }),
  );
});
