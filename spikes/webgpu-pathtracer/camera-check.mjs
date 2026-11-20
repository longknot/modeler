import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') console.error(message.text());
  });
  await page.goto(`${url}?width=64`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  const fixtures = await page.evaluate(async () => {
    const { checkCameraCoverage } = await import('/spikes/webgpu-pathtracer/camera-fixtures.ts');
    return await checkCameraCoverage();
  });
  assert.equal(fixtures.length, 8);
  const render = async (settings) => {
    try {
      return await page.evaluate((settings) => window.spike.render(settings), settings);
    } catch (error) {
      throw new Error(`${await page.locator('#error').textContent()}: ${error}`);
    }
  };
  const read = () => page.evaluate(() => window.spike.readRadiance());
  const delta = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  await render({
    samples: 1,
    bounces: 1,
    shadowMode: 'occlusion-map',
    cameraSamples: 4,
    mapBatching: false,
  });
  const initial = await page.evaluate(() => window.spike.stats());
  assert.equal(initial.cameraSamples, 4);
  assert.equal(initial.mapPreparation.passes, 4);
  assert.equal(initial.mapPreparation.submissions, 16);
  assert.equal(initial.mapCacheBytes, 64 * 48 * 96 * 4);
  console.error('Camera check: primary cache ready');
  const first = await read();
  const inspections = await page.evaluate(
    async () =>
      await Promise.all([0, 1, 2, 3].map((c) => window.spike.readOcclusionMap(32, 24, c))),
  );
  assert.deepEqual(
    inspections.map((m) => m.cameraSample),
    [0, 1, 2, 3],
  );
  assert.deepEqual(
    inspections.map((m) => m.subpixel),
    [
      [0.25, 0.25],
      [0.75, 0.25],
      [0.25, 0.75],
      [0.75, 0.75],
    ],
  );
  await render({ samples: 8 });
  const refined = await page.evaluate(() => window.spike.stats());
  assert.equal(refined.mapDispatches, initial.mapDispatches);
  assert.ok(delta(first, await read()) < 2e-5);
  assert.equal(refined.cameraPaths, 32);
  await assert.rejects(
    page.evaluate(() => window.spike.readOcclusionMap(0, 0, 4)),
    /camera/i,
  );
  for (const cameraSamples of [0, 2, 5, 17, 1.5])
    await assert.rejects(render({ cameraSamples }), /Camera/);
  const beforeGrid = await page.evaluate(() => window.spike.stats());
  await page.selectOption('#camera-samples', '9');
  await page.evaluate(() => window.spike.idle());
  console.error('Camera check: nine-camera selection complete');
  const nine = await page.evaluate(() => window.spike.stats());
  assert.equal(nine.mapBuilds, beforeGrid.mapBuilds + 1);
  assert.equal(nine.mapPreparation.passes, 9);
  assert.equal(await page.locator('#map-camera option').count(), 9);
  await page.selectOption('#map-camera', '8');
  await page.locator('#map-inspect').click();
  await page.waitForFunction(() =>
    document.querySelector('#map-info').textContent.includes('camera 9'),
  );
  await render({ cameraSamples: 4, samples: 1, bounces: 3 });
  const diffuseOne = await read();
  const cacheBeforeDiffuse = await page.evaluate(() => window.spike.stats());
  await render({ samples: 8 });
  const diffuseEight = await read();
  assert.ok(delta(diffuseOne, diffuseEight) > 1e-5, 'each camera path refines indirect lighting');
  assert.equal(
    (await page.evaluate(() => window.spike.stats())).mapDispatches,
    cacheBeforeDiffuse.mapDispatches,
  );
  await render({ gpuTiming: false, batching: false });
  assert.ok(
    delta(diffuseEight, await read()) <= 1e-6,
    'profiling/scheduling retain camera resolve',
  );
  await render({ gpuTiming: true, batching: true });
  await page.evaluate(async () => {
    await window.spike.setResolution(128);
    await window.spike.idle();
  });
  await page.evaluate(async () => {
    await window.spike.setResolution(64);
    await window.spike.idle();
  });
  assert.ok(
    delta(diffuseEight, await read()) <= 1e-6,
    'camera layers survive resolution replacement deterministically',
  );
  const fallback = await render({ shadows: false, samples: 1, bounces: 1 });
  assert.equal(fallback.mapActive, false);
  assert.equal(await page.locator('#camera-samples').isDisabled(), true);
  const fallbackFour = await read();
  await render({ cameraSamples: 16 });
  assert.ok(delta(fallbackFour, await read()) <= 1e-6, 'fallback ignores camera grid');
  await render({ shadows: true, cameraSamples: 4, bounces: 1 });
  console.error('Camera check: resize/fallback complete');
  const interrupted = await page.evaluate(async () => {
    const before = window.spike.stats();
    const old = window.spike.render({ cameraSamples: 16 });
    const deadline = Date.now() + 30000;
    while (window.spike.stats().mapDispatches === before.mapDispatches) {
      if (Date.now() > deadline)
        throw new Error(`No camera preparation dispatch: ${JSON.stringify(window.spike.stats())}`);
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    const current = window.spike.render({ cameraSamples: 4, shadowSamples: 2 });
    await Promise.all([old, current]);
    return { before, after: window.spike.stats() };
  });
  assert.equal(interrupted.after.cameraSamples, 4);
  assert.equal(interrupted.after.mapPreparation.passes, 8);
  assert.equal(
    interrupted.after.mapBuilds,
    interrupted.before.mapBuilds + 1,
    'superseded camera build not published',
  );
  await page.screenshot({ path: '/tmp/modeler-camera-grid.png', fullPage: true });
  const stopped = await page.evaluate(async () => {
    const pending = window.spike.render({ cameraSamples: 16 });
    window.spike.dispose();
    try {
      await pending;
      return 'unexpected';
    } catch (error) {
      return String(error);
    }
  });
  assert.match(stopped, /Experiment unavailable/);
  assert.deepEqual(errors, []);
  assert.equal(await page.locator('#error').textContent(), '');
  console.log(
    JSON.stringify({
      result: 'PASS',
      fixtures,
      initial,
      inspections,
      nine,
      interrupted,
      checks: [
        'analytical coverage and complete linear resolve',
        'per-camera hit and shadow ownership',
        'independent budgets and cache dispatch witnesses',
        'grid selector and camera inspector',
        'camera count invalidation',
        'diffuse refinement and profiling/scheduling equivalence',
        'resize deterministic replacement',
        'ray fallback',
        'interruption and disposal',
      ],
    }),
  );
});
