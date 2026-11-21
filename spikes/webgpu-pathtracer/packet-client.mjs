// Browser-only assertions, also reusable through native Windows Chrome CDP.
export async function checkPacketClient() {
  const api = window.spike;
  const assert = (test, message) => {
    if (!test) throw Error(message);
  };
  const equal = (a, b, message) => assert(JSON.stringify(a) === JSON.stringify(b), message);
  assert(document.querySelector('#raster-batch option[value=packets]'), 'Missing packet option');
  assert(api.stats().rasterBatch === 'triangles', 'Changed default');
  await api.render({
    shadowMode: 'raster-map',
    rasterBatch: 'triangles',
    samples: 1,
    bounces: 1,
    cameraSamples: 1,
    shadowSamples: 1,
  });
  const ref = await api.readRadiance();
  const before = api.stats();
  document.querySelector('#raster-batch').value = 'packets';
  document.querySelector('#raster-batch').dispatchEvent(new Event('change'));
  await api.idle();
  equal(await api.readRadiance(), ref, 'Packet UI image differs');
  const first = api.stats();
  assert(first.mapProjection === 'raster-packets', 'Wrong packet projection');
  assert(first.mapBuilds === before.mapBuilds + 1, 'Missing invalidation');
  assert(
    first.uploads === before.uploads && first.mapCacheBytes === before.mapCacheBytes,
    'Packet schedule reuploaded geometry or allocated persistent cache',
  );
  const { checkProjectedMaps } = await import('/spikes/webgpu-pathtracer/map-fixtures.ts');
  window.packetProgress = 'independent rays';
  let cases = 0;
  for (const size of [4, 6, 8])
    cases += (await checkProjectedMaps(size, 1, 'raster-packets')).length;
  assert(cases === 84, 'Missing independent-ray cases');
  const { checkPacketFixtures } = await import('/spikes/webgpu-pathtracer/packet-fixtures.ts');
  window.packetProgress = 'directed fixtures';
  const directed = await checkPacketFixtures();
  window.packetProgress = 'lifecycle';
  await api.render({ cameraSamples: 4, shadowSamples: 2, seed: 91, samples: 2, bounces: 3 });
  const multi = await api.readRadiance();
  const masks = async () =>
    Promise.all([0, 1, 2, 3].map(async (c) => (await api.readOcclusionMap(32, 24, c)).bits));
  const maps = await masks();
  await api.render({ rasterBatch: 'triangles' });
  equal(await api.readRadiance(), multi, 'Multi-pass image differs');
  equal(await masks(), maps, 'Camera masks differ');
  await api.render({ rasterBatch: 'packets', mapBatching: false, gpuTiming: false });
  equal(await api.readRadiance(), multi, 'Untimed single-chunk image differs');
  await api.render({ mapBatching: true });
  equal(await api.readRadiance(), multi, 'Batched packet image differs');
  const cache = api.stats();
  const reused = await api.render({ samples: 4, bounces: 1 });
  assert(
    reused.mapPreparation.reused && reused.mapDispatches === cache.mapDispatches,
    'Diffuse change rebuilt packet maps',
  );
  const valid = api.stats();
  for (const rasterBatch of ['bad', 4, null]) {
    let rejected = false;
    try {
      await api.render({ rasterBatch });
    } catch {
      rejected = true;
    }
    assert(rejected, 'Accepted invalid packet option');
  }
  equal(api.stats(), valid, 'Rejected option mutated state');
  await api.setResolution(128);
  await api.idle();
  await api.setResolution(64);
  await api.idle();
  const rebuilt = await api.readRadiance();
  await api.render({ rasterBatch: 'triangles' });
  equal(await api.readRadiance(), rebuilt, 'Resize differs');
  await api.selectScene('tendrils-preview');
  await api.idle();
  await api.render({ rasterBatch: 'packets', cameraSamples: 1, shadowSamples: 1, samples: 1 });
  const preview = await api.readRadiance();
  await api.render({ rasterBatch: 'triangles' });
  equal(await api.readRadiance(), preview, 'Preview differs');
  const old = api.render({ rasterBatch: 'packets', shadowSamples: 16 });
  await new Promise((r) => setTimeout(r, 10));
  await Promise.all([old, api.render({ rasterBatch: 'triangles', shadowSamples: 1 })]);
  assert(api.stats().mapProjection === 'raster-triangles', 'Cancellation lost replacement');
  const pending = api.render({ rasterBatch: 'packets', shadowSamples: 16 });
  api.dispose();
  let stopped = false;
  try {
    await pending;
  } catch {
    stopped = true;
  }
  assert(stopped, 'Disposed packet work completed');
  return { result: 'PASS', cases, directed, first };
}

export async function checkPacketColdClient() {
  const api = window.spike;
  const stats = await api.render({ shadowMode: 'raster-map', rasterBatch: 'packets', samples: 1 });
  if (stats.timings.supported) throw Error('Timing feature was not disabled');
  if (!(await api.readRadiance()).every(Number.isFinite)) throw Error('Nonfinite untimed packets');
  await api.setResolution(65);
  await api.idle();
  const odd = await api.readRadiance();
  const edge = await api.readOcclusionMap(64, 48, 3);
  const retained = api.stats();
  await api.render({ rasterBatch: 'triangles' });
  if (JSON.stringify(await api.readRadiance()) !== JSON.stringify(odd))
    throw Error('Odd-size host packet scheduling differs');
  if (JSON.stringify((await api.readOcclusionMap(64, 48, 3)).bits) !== JSON.stringify(edge.bits))
    throw Error('Odd final camera/pixel map differs');
  await api.render({ rasterBatch: 'packets' });
  if (api.stats().uploads !== retained.uploads || api.stats().mapCacheBytes !== 65 * 49 * 96 * 4)
    throw Error('Odd-size packet switch changed geometry/cache allocation');
  const pending = api.render({ mapSize: 4 });
  api.dispose();
  let rejected = false;
  try {
    await pending;
  } catch {
    rejected = true;
  }
  if (!rejected) throw Error('Cold packet compilation survived disposal');
  return { result: 'PASS', stats };
}
