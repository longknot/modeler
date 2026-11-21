// Browser-only diagnostic. Image readbacks are outside preparation timings.
export async function compareRasterModes(scene, width = 512, cameras = 4) {
  const api = window.spike;
  await api.render({
    shadowMode: 'rays',
    samples: 1,
    bounces: 1,
    seed: 0,
    cameraSamples: cameras,
    shadowSamples: 1,
    mapSize: 8,
    mapTriangleBatch: 8,
    mapBatching: true,
    gpuTiming: true,
  });
  await api.selectScene(scene);
  await api.setResolution(128);
  await api.idle();
  const variants = [
    { shadowMode: 'occlusion-map' },
    { shadowMode: 'raster-map', rasterBatch: 'hits' },
    { shadowMode: 'raster-map', rasterBatch: 'triangles' },
  ];
  for (const variant of variants) await api.render(variant);
  await api.render({ shadowMode: 'rays' });
  await api.setResolution(width);
  await api.idle();
  let angular;
  const rasters = {};
  const runs = [];
  for (const index of [0, 1, 2, 0, 2, 1]) {
    const stats = await api.render({ ...variants[index], samples: 1, bounces: 1 });
    if (stats.mapPreparation.reused) throw Error('Timing reused a cache');
    const pixels = await api.readRadiance();
    if (!pixels.every(Number.isFinite)) throw Error('Nonfinite raster comparison');
    angular ??= pixels;
    let squared = 0;
    let maxDelta = 0;
    for (let i = 0; i < pixels.length; i++) {
      const delta = Math.abs(pixels[i] - angular[i]);
      squared += delta * delta;
      maxDelta = Math.max(maxDelta, delta);
    }
    if (index > 0) {
      rasters[index] ??= pixels;
      for (let i = 0; i < pixels.length; i++)
        if (pixels[i] !== rasters[index][i]) throw Error('Raster rebuild is not deterministic');
      const other = rasters[index === 1 ? 2 : 1];
      if (other)
        for (let i = 0; i < pixels.length; i++)
          if (pixels[i] !== other[i]) throw Error('Raster schedules differ');
    }
    const map = await api.readOcclusionMap(Math.floor(width / 2), Math.floor(stats.height / 2));
    runs.push({ variant: index, stats, rmse: Math.sqrt(squared / pixels.length), maxDelta, map });
  }
  const before = api.stats();
  const diffuse = await api.render({ samples: 8, bounces: 3 });
  if (diffuse.mapDispatches !== before.mapDispatches)
    throw Error('Diffuse samples rebuilt raster maps');
  if (!(await api.readRadiance()).every(Number.isFinite))
    throw Error('Nonfinite diffuse raster paths');
  // Rays use progressive camera jitter; equal light-direction counts are not equal quality.
  const rays = await api.render({ shadowMode: 'rays', samples: 64 * cameras, bounces: 1 });
  const raster = await api.render({
    shadowMode: 'raster-map',
    rasterBatch: 'triangles',
    samples: 8,
    bounces: 3,
  });
  return { scene, width, cameras, adapter: api.adapter, runs, diffuse, rays, raster };
}
