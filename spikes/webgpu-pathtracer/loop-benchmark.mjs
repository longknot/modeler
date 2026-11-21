// Browser-only paired benchmark. Native CDP alternates identical seeds/pages.
import { loopImageHash } from './loop-client.mjs';

export async function prepareLoopBenchmark(width = 512) {
  const api = window.spike;
  await api.render({
    shadowMode: 'rays',
    traversal: 'bvh',
    shadowTraversal: 'any-hit',
    samples: 1,
    bounces: 1,
    seed: 0,
    cameraSamples: 4,
    shadowSamples: 1,
    mapSize: 8,
    rasterBatch: 'triangles',
    mapBatching: true,
    batching: true,
    gpuTiming: true,
  });
  await api.selectScene('tendrils');
  await api.setResolution(128);
  await api.idle();
  await api.render({ shadowMode: 'raster-map' });
  await api.render({ samples: 8, bounces: 3 });
  await api.render({ shadowMode: 'rays', cameraSamples: 1 });
  await api.setResolution(width);
  await api.idle();
  return { adapter: api.adapter, stats: api.stats() };
}

export async function measureLoopBenchmark(seed) {
  const api = window.spike;
  window.loopProgress = { seed, stage: 'map setup' };
  const setup = await api.render({
    shadowMode: 'raster-map',
    rasterBatch: 'triangles',
    cameraSamples: 4,
    shadowSamples: 1,
    mapSize: 8,
    samples: 1,
    bounces: 1,
    seed,
  });
  if (setup.mapPreparation.reused) throw Error('Benchmark map setup was cached');
  const hash = async () => {
    const pixels = await api.readRadiance();
    if (!pixels.every(Number.isFinite)) throw Error('Nonfinite benchmark image');
    return await loopImageHash(pixels);
  };
  const hashes = { setup: await hash() };
  const masks = await Promise.all(
    [0, 1, 2, 3].map(
      async (camera) =>
        (
          await api.readOcclusionMap(
            Math.floor(setup.width / 2),
            Math.floor(setup.height / 2),
            camera,
          )
        ).bits,
    ),
  );
  window.loopProgress = { seed, stage: 'cached diffuse' };
  const diffuse = await api.render({ samples: 8, bounces: 3 });
  if (!diffuse.mapPreparation.reused || diffuse.mapDispatches !== setup.mapDispatches)
    throw Error('Diffuse benchmark rebuilt maps');
  hashes.diffuse = await hash();
  window.loopProgress = { seed, stage: 'ray-only transport' };
  const rays = await api.render({ shadowMode: 'rays', cameraSamples: 1 });
  hashes.rays = await hash();
  if (rays.uploads !== setup.uploads || rays.bvhBuilds !== setup.bvhBuilds)
    throw Error('Loop benchmark reuploaded geometry');
  return { seed, loopMode: setup.loopMode, setup, diffuse, rays, hashes, masks };
}
