// Browser diagnostic: call on an idle spike in an isolated native-GPU session.
// Keep image/mask readbacks outside the measured preparation interval.
export async function compareProjectionBatches(scene, width = 512) {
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
  await api.selectScene(scene);
  await api.setResolution(128);
  await api.idle();
  for (const mapTriangleBatch of [1, 4, 8])
    await api.render({ shadowMode: 'occlusion-map', mapTriangleBatch });
  // Resize while using rays to avoid accidentally measuring an extra map build.
  await api.render({ shadowMode: 'rays' });
  await api.setResolution(width);
  await api.idle();
  let reference;
  let referenceMasks;
  const runs = [];
  for (const batch of [1, 4, 8, 1, 8, 4]) {
    const stats = await api.render({ shadowMode: 'occlusion-map', mapTriangleBatch: batch });
    if (stats.mapPreparation.reused) throw Error('Benchmark accidentally reused maps');
    const pixels = await api.readRadiance();
    if (!pixels.every(Number.isFinite)) throw Error('Nonfinite benchmark radiance');
    const masks = [];
    for (const camera of [0, 1, 2, 3]) {
      const map = await api.readOcclusionMap(
        Math.floor(width / 2),
        Math.floor(stats.height / 2),
        camera,
      );
      masks.push(map.bits);
    }
    reference ??= pixels;
    referenceMasks ??= masks;
    let maxDelta = 0;
    for (let i = 0; i < pixels.length; i++)
      maxDelta = Math.max(maxDelta, Math.abs(pixels[i] - reference[i]));
    if (maxDelta !== 0 || JSON.stringify(masks) !== JSON.stringify(referenceMasks))
      throw Error(`Batch${batch} differs from scalar reference: ${maxDelta}`);
    runs.push({ batch, stats, maxDelta, masks });
  }
  const current = api.stats();
  const reuse = await api.render({ samples: 8, bounces: 3 });
  if (reuse.mapDispatches !== current.mapDispatches) throw Error('Diffuse change rebuilt maps');
  return {
    scene,
    width,
    adapter: api.adapter,
    runs,
    reuse,
    finite: (await api.readRadiance()).every(Number.isFinite),
  };
}
