// Focused final-width checks and lifecycle, no atlas work.
export async function checkFinalCircular() {
  const api = window.spike;
  const { checkProjectedMaps } = await import('/spikes/webgpu-pathtracer/map-fixtures.ts');
  let cases = 0;
  for (const size of [4, 6])
    for (const builder of ['median', 'sah'])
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
          builder,
          32,
        )
      ).length;
  await api.render({
    shadowMode: 'raster-map',
    rasterBatch: 'triangles',
    rasterTeam: 32,
    samples: 1,
    bounces: 1,
    cameraSamples: 1,
    shadowSamples: 1,
  });
  await api.selectScene('tendrils-preview');
  await api.idle();
  const interrupted = api.render({ shadowSamples: 16 });
  const before = api.stats();
  const deadline = Date.now() + 30000;
  while (api.stats().mapDispatches === before.mapDispatches) {
    if (Date.now() > deadline) throw Error('No circular work submitted');
    await new Promise((r) => setTimeout(r, 2));
  }
  await Promise.all([interrupted, api.render({ shadowSamples: 1, seed: 91 })]);
  if (!(await api.readRadiance()).every(Number.isFinite))
    throw Error('Bad interrupted circular image');
  const pending = api.render({ shadowSamples: 16 });
  api.dispose();
  let stopped = false;
  try {
    await pending;
  } catch {
    stopped = true;
  }
  if (!stopped) throw Error('Disposed circular render completed');
  return { result: 'PASS', cases };
}
export async function checkFinalCircularCold() {
  const api = window.spike;
  const stats = await api.render({
    shadowMode: 'raster-map',
    rasterBatch: 'triangles',
    rasterTeam: 32,
    samples: 1,
    bounces: 1,
    cameraSamples: 4,
    shadowSamples: 2,
    gpuTiming: false,
  });
  if (stats.timings.supported) throw Error('Timestamp feature unexpectedly enabled');
  if (!(await api.readRadiance()).every(Number.isFinite)) throw Error('Bad untimed image');
  const pending = api.render({ mapSize: 4 });
  api.dispose();
  let stopped = false;
  try {
    await pending;
  } catch {
    stopped = true;
  }
  if (!stopped) throw Error('Cold pipeline survived disposal');
  return { result: 'PASS' };
}
