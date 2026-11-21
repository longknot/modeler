import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}?width=64`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  const render = (p) => page.evaluate((p) => window.spike.render(p), p);
  const read = () => page.evaluate(() => window.spike.readRadiance());
  const reference = await render({
    shadowMode: 'atlas-map',
    mapBatching: false,
    atlasCompaction: false,
    atlasCandidates: 16,
    samples: 1,
    bounces: 1,
    cameraSamples: 4,
    shadowSamples: 2,
  });
  assert.equal(reference.mapPreparation.atlas.batches, reference.mapPreparation.atlas.windows);
  const pixels = await read();
  const map = await page.evaluate(() => window.spike.readOcclusionMap(32, 24));
  const batched = await render({ mapBatching: true });
  assert.deepEqual(await read(), pixels);
  assert.deepEqual(
    (await page.evaluate(() => window.spike.readOcclusionMap(32, 24))).bits,
    map.bits,
  );
  for (const key of ['candidates', 'triangles'])
    assert.equal(batched.mapPreparation.atlas[key], reference.mapPreparation.atlas[key]);
  assert.equal(batched.mapPreparation.atlas.firstBatchWindows, 1);
  assert.equal(await page.locator('#map-batching').isDisabled(), false);
  const compact = await render({ atlasCompaction: true });
  assert.deepEqual(await read(), pixels);
  for (const key of ['candidates', 'triangles'])
    assert.equal(compact.mapPreparation.atlas[key], reference.mapPreparation.atlas[key]);
  assert.ok(
    compact.mapPreparation.atlas.scheduledHits < batched.mapPreparation.atlas.scheduledHits,
  );
  assert.equal(await page.locator('#atlas-compaction').isDisabled(), false);
  const accepted = await page.evaluate(() => window.spike.stats());
  for (const atlasCompaction of [0, 1, 'true', null])
    await assert.rejects(render({ atlasCompaction }), /Atlas compaction/);
  assert.deepEqual(await page.evaluate(() => window.spike.stats()), accepted);

  const fixtures = await page.evaluate(async () => {
    const { checkAtlasMaps } = await import('/spikes/webgpu-pathtracer/atlas-fixtures.ts');
    const results = [];
    for (const size of [4, 6, 8])
      for (const quota of [16, 64]) {
        const reference = await checkAtlasMaps(size, quota, false, false);
        const batched = await checkAtlasMaps(size, quota, true, false);
        const compact = await checkAtlasMaps(size, quota, true, true);
        results.push({ size, quota, reference, batched, compact });
      }
    return results;
  });
  for (const { reference, batched, compact } of fixtures)
    for (let i = 0; i < reference.length; i++) {
      for (const key of ['candidates', 'triangles']) {
        assert.equal(batched[i].atlas[key], reference[i].atlas[key]);
        assert.equal(compact[i].atlas[key], reference[i].atlas[key]);
      }
      assert.equal(reference[i].atlas.batches, reference[i].atlas.windows);
      assert.ok(batched[i].atlas.maxBatchWindows <= 16);
    }
  const directed = await page.evaluate(async () => {
    const { checkAtlasBatchFaults, checkAtlasCompletionTail } = await import(
      '/spikes/webgpu-pathtracer/atlas-batch-fixtures.ts'
    );
    return { faults: await checkAtlasBatchFaults(), tails: await checkAtlasCompletionTail() };
  });
  assert.equal(directed.faults.length, 2);
  assert.equal(directed.tails.length, 2);
  assert.ok(
    fixtures.some(({ batched }) =>
      batched.some((r) => r.atlas.maxBatchWindows > 1 && r.atlas.batches < r.atlas.windows),
    ),
  );
  await render({ gpuTiming: false });
  assert.deepEqual(await read(), pixels);
  const reuse = await render({ samples: 8 });
  assert.equal(reuse.mapPreparation.reused, true);
  assert.equal(reuse.mapPreparation.atlas, null);
  await page.evaluate(() => window.spike.dispose());
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', reference, batched, fixtures, directed }));
});
