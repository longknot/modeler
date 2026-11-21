// Matched seeded full-tendrils comparisons, readbacks outside phase timings.
import { loopImageHash } from './loop-client.mjs';
export async function prepareBvhBenchmark(width = 512) {
  const api = window.spike;
  await api.render({
    shadowMode: 'raster-map',
    rasterBatch: 'triangles',
    samples: 1,
    bounces: 1,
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
  await api.setResolution(width);
  await api.idle();
  return { adapter: api.adapter, stats: api.stats() };
}
export async function measureBvh(seed) {
  const api = window.spike;
  const stats = await api.render({ seed, samples: 1, bounces: 1 });
  if (stats.mapPreparation.reused) throw Error('BVH benchmark reused maps');
  const pixels = await api.readRadiance();
  if (!pixels.every(Number.isFinite)) throw Error('Nonfinite BVH image');
  const masks = await Promise.all(
    [0, 1, 2, 3].map(
      async (c) =>
        (await api.readOcclusionMap(Math.floor(stats.width / 2), Math.floor(stats.height / 2), c))
          .bits,
    ),
  );
  return {
    seed,
    strategy: stats.bvhStrategy,
    stats,
    hash: await loopImageHash(pixels),
    masks,
    work: await api.readMapWork(),
  };
}
