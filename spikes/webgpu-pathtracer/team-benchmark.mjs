// Native diagnostic. Hashes and candidate readbacks happen after timed preparation.
import { loopImageHash } from './loop-client.mjs';
export async function prepareTeamBenchmark(width = 512) {
  const api = window.spike;
  await api.render({
    shadowMode: 'raster-map',
    rasterBatch: 'triangles',
    samples: 1,
    bounces: 1,
    rasterTeam: 8,
    cameraSamples: 4,
    shadowSamples: 1,
    mapSize: 8,
    seed: 0,
    gpuTiming: true,
    mapBatching: true,
  });
  await api.selectScene('tendrils');
  await api.setResolution(128);
  await api.idle();
  for (const rasterTeam of [8, 16, 32, 64]) await api.render({ rasterTeam });
  await api.setResolution(width);
  await api.idle();
  await api.render({ rasterTeam: 8, seed: 12345 });
  return { adapter: api.adapter, stats: api.stats() };
}
export async function measureTeam(rasterTeam, seed, includeDiffuse = false) {
  const api = window.spike;
  window.teamProgress = { rasterTeam, seed };
  const stats = await api.render({ rasterTeam, seed, samples: 1, bounces: 1 });
  if (stats.mapPreparation.reused) throw Error('Team benchmark reused maps');
  const pixels = await api.readRadiance();
  if (!pixels.every(Number.isFinite)) throw Error('Nonfinite team image');
  const masks = await Promise.all(
    [0, 1, 2, 3].map(
      async (c) =>
        (await api.readOcclusionMap(Math.floor(stats.width / 2), Math.floor(stats.height / 2), c))
          .bits,
    ),
  );
  const result = {
    seed,
    rasterTeam,
    stats,
    hash: await loopImageHash(pixels),
    masks,
    work: await api.readMapWork(),
  };
  if (includeDiffuse) {
    result.diffuse = await api.render({ samples: 8, bounces: 3 });
    if (!result.diffuse.mapPreparation.reused) throw Error('Diffuse rebuilt team maps');
    const image = await api.readRadiance();
    if (!image.every(Number.isFinite)) throw Error('Nonfinite diffuse team image');
    result.diffuseHash = await loopImageHash(image);
  }
  return result;
}
