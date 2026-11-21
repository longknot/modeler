// Shared browser assertions, usable by SwiftShader and native Windows Chrome CDP.
export async function loopImageHash(pixels) {
  const bytes = new TextEncoder().encode(JSON.stringify(pixels));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, '0')).join('');
}

export async function collectLoopImages(quick = false) {
  const api = window.spike;
  const mode = new URLSearchParams(location.search).get('loops') ?? 'original';
  if (api.stats().loopMode !== mode) throw Error('Wrong compiled loop mode');
  const rows = [];
  const patches = [
    { shadowMode: 'rays', traversal: 'bvh', shadowTraversal: 'any-hit' },
    { shadowMode: 'rays', traversal: 'bvh', shadowTraversal: 'closest-hit' },
    { shadowMode: 'rays', traversal: 'brute-force', shadowTraversal: 'any-hit' },
    { shadowMode: 'occlusion-map', traversal: 'bvh', mapTriangleBatch: 1 },
    { shadowMode: 'occlusion-map', traversal: 'bvh', mapTriangleBatch: 8 },
    { shadowMode: 'raster-map', rasterBatch: 'hits' },
    { shadowMode: 'raster-map', rasterBatch: 'triangles' },
    { shadowMode: 'raster-map', rasterBatch: 'packets' },
    { shadowMode: 'atlas-map', atlasClipping: 'compute', atlasCompaction: false },
    { shadowMode: 'atlas-map', atlasClipping: 'compute', atlasCompaction: true },
  ];
  for (const [index, patch] of patches.entries()) {
    if (quick && index !== 0 && index !== 6) continue;
    window.loopProgress = patch;
    const stats = await api.render({
      samples: 4,
      bounces: 3,
      seed: 17,
      cameraSamples: 4,
      shadowSamples: 2,
      mapSize: 8,
      gpuTiming: false,
      ...patch,
    });
    const pixels = await api.readRadiance();
    if (!pixels.every(Number.isFinite)) throw Error('Nonfinite loop comparison');
    const masks = stats.mapActive
      ? await Promise.all(
          [0, 1, 2, 3].map(async (c) => (await api.readOcclusionMap(32, 24, c)).bits),
        )
      : [];
    rows.push({ patch, hash: await loopImageHash(pixels), masks });
  }
  api.dispose();
  return { mode, rows };
}

export async function checkBoundedLoopFixtures() {
  const { checkProjectedMaps } = await import('/spikes/webgpu-pathtracer/map-fixtures.ts');
  let cases = 0;
  for (const size of [4, 6, 8]) {
    for (const projection of ['angular', 'raster-hits', 'raster-triangles', 'raster-packets']) {
      window.loopProgress = { size, projection };
      cases += (
        await checkProjectedMaps(size, 1, projection, 64, true, false, 'compute', 'bounded')
      ).length;
    }
    for (const quota of [16, 64]) {
      window.loopProgress = { size, projection: 'raster-atlas', quota };
      cases += (
        await checkProjectedMaps(size, 1, 'raster-atlas', quota, true, false, 'compute', 'bounded')
      ).length;
    }
  }
  if (cases !== 528) throw Error(`Missing bounded loop cases: ${cases}`);
  const { checkPacketFixtures } = await import('/spikes/webgpu-pathtracer/packet-fixtures.ts');
  const packets = await checkPacketFixtures('bounded');
  const { checkShadowVisibility } = await import('/spikes/webgpu-pathtracer/shadow-check.ts');
  const visibility = await checkShadowVisibility('bounded');
  return { result: 'PASS', cases, packets, visibility };
}
