// Focused cooperative-team checks, no atlas work or repository-wide suite.
export async function checkRasterTeams(matrix = false) {
  const api = window.spike;
  const assert = (test, message) => {
    if (!test) throw Error(message);
  };
  const equal = (a, b, message) => assert(JSON.stringify(a) === JSON.stringify(b), message);
  const { checkProjectedMaps } = await import('/spikes/webgpu-pathtracer/map-fixtures.ts');
  let cases = 0;
  for (const size of matrix ? [4, 6, 8] : [8])
    for (const width of [16, 32, 64]) {
      cases += (
        await checkProjectedMaps(
          size,
          1,
          'raster-triangles',
          64,
          true,
          false,
          'compute',
          'original',
          'median',
          width,
        )
      ).length;
    }
  const { checkPacketFixtures } = await import('/spikes/webgpu-pathtracer/packet-fixtures.ts');
  const packets = await checkPacketFixtures('original', 64);
  await api.render({
    shadowMode: 'raster-map',
    rasterBatch: 'triangles',
    rasterTeam: 8,
    samples: 2,
    bounces: 3,
    cameraSamples: 4,
    shadowSamples: 2,
    seed: 17,
  });
  const reference = await api.readRadiance();
  const before = api.stats();
  const masks = async () =>
    Promise.all([0, 1, 2, 3].map(async (c) => (await api.readOcclusionMap(32, 24, c)).bits));
  const expected = await masks();
  const work = { 8: await api.readMapWork() };
  for (const rasterTeam of [16, 32, 64]) {
    await api.render({ rasterTeam });
    equal(await api.readRadiance(), reference, 'Team image differs');
    equal(await masks(), expected, 'Team masks differ');
    const stats = api.stats();
    assert(
      stats.uploads === before.uploads && stats.bvhBuilds === before.bvhBuilds,
      'Geometry rebuilt',
    );
    assert(stats.mapCacheBytes === before.mapCacheBytes, 'Cache allocation changed');
    work[rasterTeam] = await api.readMapWork();
  }
  await api.render({ rasterBatch: 'packets' });
  equal(await api.readRadiance(), reference, 'Maximum packet team image differs');
  await api.render({ rasterBatch: 'hits', rasterTeam: 8 });
  const scalar = await api.readRadiance();
  const old = api.stats();
  const ignored = await api.render({ rasterTeam: 64 });
  equal(await api.readRadiance(), scalar, 'Independent-hit result depends on team size');
  assert(
    ignored.mapPreparation.reused && ignored.mapDispatches === old.mapDispatches,
    'Independent-hit cache invalidated',
  );
  const valid = api.stats();
  for (const rasterTeam of [0, 7, 128, null]) {
    let rejected = false;
    try {
      await api.render({ rasterTeam });
    } catch {
      rejected = true;
    }
    assert(rejected, 'Invalid team size accepted');
  }
  equal(api.stats(), valid, 'Invalid team setting mutated state');
  await api.render({
    rasterBatch: 'triangles',
    rasterTeam: 32,
    samples: 1,
    bounces: 1,
    cameraSamples: 1,
    shadowSamples: 1,
  });
  await api.setResolution(65);
  await api.idle();
  const odd = await api.readRadiance();
  await api.render({ rasterTeam: 8 });
  equal(await api.readRadiance(), odd, 'Odd-size image differs');
  api.dispose();
  return { result: 'PASS', cases, packetCases: packets.length, work };
}
