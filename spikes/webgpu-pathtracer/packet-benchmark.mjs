// Browser-only native GPU diagnostic. Readbacks are outside preparation timings.
export async function comparePacketTraversal(width = 512) {
  const api = window.spike;
  await api.render({
    shadowMode: 'rays',
    samples: 1,
    bounces: 1,
    seed: 0,
    cameraSamples: 4,
    shadowSamples: 1,
    mapSize: 8,
    mapBatching: true,
    gpuTiming: true,
  });
  await api.selectScene('tendrils');
  await api.setResolution(128);
  await api.idle();
  for (const rasterBatch of ['triangles', 'packets'])
    await api.render({ shadowMode: 'raster-map', rasterBatch });
  await api.render({ shadowMode: 'rays' });
  await api.setResolution(width);
  await api.idle();
  let reference;
  let referenceMasks;
  const runs = [];
  for (const rasterBatch of ['triangles', 'packets', 'triangles', 'packets']) {
    window.packetProgress = { rasterBatch, completed: runs.length };
    const stats = await api.render({ shadowMode: 'raster-map', rasterBatch });
    if (stats.mapPreparation.reused) throw Error('Benchmark reused maps');
    const pixels = await api.readRadiance();
    if (!pixels.every(Number.isFinite)) throw Error('Nonfinite packet render');
    reference ??= pixels;
    let maxDelta = 0;
    for (let i = 0; i < pixels.length; i++)
      maxDelta = Math.max(maxDelta, Math.abs(pixels[i] - reference[i]));
    if (maxDelta !== 0) throw Error(`Packet image differs: ${maxDelta}`);
    const masks = await Promise.all(
      [0, 1, 2, 3].map(
        async (camera) =>
          (await api.readOcclusionMap(Math.floor(width / 2), Math.floor(stats.height / 2), camera))
            .bits,
      ),
    );
    referenceMasks ??= masks;
    if (JSON.stringify(masks) !== JSON.stringify(referenceMasks))
      throw Error('Camera masks differ');
    runs.push({ rasterBatch, stats, maxDelta, masks });
  }
  const before = api.stats();
  const diffuse = await api.render({ samples: 8, bounces: 3 });
  if (diffuse.mapDispatches !== before.mapDispatches) throw Error('Diffuse rebuilt maps');
  if (!(await api.readRadiance()).every(Number.isFinite)) throw Error('Nonfinite diffuse paths');
  document.querySelector('#samples').value = '8';
  document.querySelector('#bounces').value = '3';
  return { adapter: api.adapter, width, runs, diffuse };
}
