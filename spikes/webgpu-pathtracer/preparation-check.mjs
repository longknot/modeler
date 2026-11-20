import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}?width=64`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  await page.evaluate(() => window.spike.render({ samples: 1, bounces: 1 }));
  const fixtures = await page.evaluate(async () => {
    const { checkPreparationBatches } = await import(
      '/spikes/webgpu-pathtracer/preparation-fixtures.ts'
    );
    return [await checkPreparationBatches(), await checkPreparationBatches(false)];
  });
  const render = (settings) => page.evaluate((settings) => window.spike.render(settings), settings);
  const read = () => page.evaluate(() => window.spike.readRadiance());
  const masks = () =>
    page.evaluate(
      async () =>
        await Promise.all([0, 1, 2, 3].map((c) => window.spike.readOcclusionMap(32, 24, c))),
    );
  await render({
    shadowMode: 'occlusion-map',
    cameraSamples: 4,
    shadowSamples: 2,
    mapBatching: false,
    samples: 2,
    bounces: 3,
  });
  const reference = await read();
  const referenceMasks = await masks();
  const before = await page.evaluate(() => window.spike.stats());
  await page.locator('#map-batching').check();
  await page.evaluate(() => window.spike.idle());
  const adaptive = await page.evaluate(() => window.spike.stats());
  assert.equal(adaptive.mapBatching, true);
  assert.equal(
    adaptive.mapBuilds,
    before.mapBuilds + 1,
    'toggle forces a fresh reference comparison',
  );
  assert.deepEqual(await read(), reference, 'batching leaves every linear float unchanged');
  const afterMasks = await masks();
  for (let c = 0; c < 4; c++)
    for (const field of ['bits', 'radiance', 'valid', 'candidates'])
      assert.deepEqual(afterMasks[c][field], referenceMasks[c][field]);
  assert.equal(adaptive.mapPreparation.chunks, 24);
  assert.equal(adaptive.mapPreparation.firstBatchChunks, 1);
  assert.equal(adaptive.mapPreparation.submissions, adaptive.mapPreparation.batches + 4);
  assert.ok(adaptive.mapPreparation.maxBatchChunks <= 16);
  await render({ samples: 8 });
  const reused = await page.evaluate(() => window.spike.stats());
  assert.equal(reused.mapDispatches, adaptive.mapDispatches);
  assert.equal(reused.mapPreparation.batches, 0);
  const stable = await page.evaluate(() => window.spike.stats());
  await assert.rejects(render({ mapBatching: 1 }), /boolean/);
  assert.deepEqual(await page.evaluate(() => window.spike.stats()), stable);
  const interrupted = await page.evaluate(async () => {
    const before = window.spike.stats();
    const old = window.spike.render({ shadowSamples: 16 });
    const deadline = Date.now() + 30000;
    while (window.spike.stats().mapDispatches === before.mapDispatches) {
      if (Date.now() > deadline) throw new Error('No projection dispatch');
      await new Promise((r) => setTimeout(r, 2));
    }
    const current = window.spike.render({ cameraSamples: 1, shadowSamples: 1 });
    await Promise.all([old, current]);
    return { before, after: window.spike.stats() };
  });
  assert.equal(interrupted.after.mapBuilds, interrupted.before.mapBuilds + 1);
  assert.equal(interrupted.after.mapPreparation.chunks, 3);
  const stopped = await page.evaluate(async () => {
    const pending = window.spike.render({ shadowSamples: 16 });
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
      adaptive,
      interrupted,
      checks: [
        'actual projection counts and full/partial timestamp windows',
        'wall-estimate fallback without timestamp feature',
        'bit-exact lit-image and per-camera map equivalence',
        'UI reference toggle and fresh preparation',
        'cache reuse and validation atomicity',
        'revision interruption and disposal',
      ],
    }),
  );
});
