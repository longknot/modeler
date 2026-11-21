// Focused circular-render checks, shared by software and native Chrome.
import { loopImageHash } from './loop-client.mjs';
export async function collectBvhImages() {
  const api = window.spike;
  const rows = [];
  for (const scene of ['boxes', 'tendrils-preview']) {
    await api.selectScene(scene);
    await api.idle();
    for (const rasterBatch of ['hits', 'triangles', 'packets']) {
      const stats = await api.render({
        shadowMode: 'raster-map',
        rasterBatch,
        samples: 1,
        bounces: 1,
        cameraSamples: 4,
        shadowSamples: 2,
        seed: 17,
      });
      const pixels = await api.readRadiance();
      if (!pixels.every(Number.isFinite)) throw Error('Nonfinite BVH image');
      const masks = await Promise.all(
        [0, 1, 2, 3].map(async (c) => (await api.readOcclusionMap(32, 24, c)).bits),
      );
      rows.push({ scene, rasterBatch, hash: await loopImageHash(pixels), masks });
      if (!['median', 'sah'].includes(stats.bvhStrategy)) throw Error('Missing builder metadata');
    }
  }
  const before = api.stats();
  const reused = await api.render({ samples: 2, bounces: 3 });
  if (!reused.mapPreparation.reused || reused.uploads !== before.uploads)
    throw Error('BVH map cache rebuilt');
  if (!(await api.readRadiance()).every(Number.isFinite))
    throw Error('Nonfinite diffuse refinement');
  api.dispose();
  return rows;
}
export async function checkSahFixtures(matrix = false) {
  const { checkProjectedMaps } = await import('/spikes/webgpu-pathtracer/map-fixtures.ts');
  let cases = 0;
  for (const size of matrix ? [4, 6, 8] : [8]) {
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
        'sah',
      )
    ).length;
  }
  const { checkShadowVisibility } = await import('/spikes/webgpu-pathtracer/shadow-check.ts');
  return { result: 'PASS', cases, visibility: await checkShadowVisibility('original', 'sah') };
}
