// Isolated native diagnostic; all image/status readbacks occur outside recorded GPU passes.
export async function compareAtlasModes(scene, width = 512, cameras = 4) {
  const api = window.spike;
  await api.render({
    shadowMode: 'rays',
    shadows: true,
    lightRadius: 0.5,
    traversal: 'bvh',
    shadowTraversal: 'any-hit',
    samples: 1,
    bounces: 1,
    seed: 0,
    cameraSamples: cameras,
    shadowSamples: 1,
    mapSize: 8,
    mapTriangleBatch: 8,
    rasterBatch: 'triangles',
    mapBatching: true,
    gpuTiming: true,
  });
  await api.selectScene(scene);
  await api.setResolution(128);
  await api.idle();
  const modes = [
    { shadowMode: 'raster-map' },
    { shadowMode: 'atlas-map', atlasCandidates: 16 },
    { shadowMode: 'atlas-map', atlasCandidates: 64 },
    { shadowMode: 'occlusion-map' },
  ];
  for (const mode of modes) await api.render(mode);
  await api.render({ shadowMode: 'rays' });
  await api.setResolution(width);
  await api.idle();
  const runs = [];
  let software;
  let hardware;
  for (const mode of scene === 'tendrils' ? [0, 2, 3, 2] : [0, 1, 2, 3, 2, 1]) {
    const stats = await api.render({ ...modes[mode], samples: 1, bounces: 1 });
    if (stats.mapPreparation.reused) throw Error('Comparison reused a map cache');
    const pixels = await api.readRadiance();
    if (!pixels.every(Number.isFinite)) throw Error('Nonfinite atlas output');
    software ??= pixels;
    let sum = 0;
    let maxDelta = 0;
    for (let i = 0; i < pixels.length; i++) {
      const d = Math.abs(pixels[i] - software[i]);
      sum += d * d;
      maxDelta = Math.max(maxDelta, d);
    }
    if (mode === 1 || mode === 2) {
      hardware ??= pixels;
      for (let i = 0; i < pixels.length; i++)
        if (pixels[i] !== hardware[i]) throw Error('Atlas quota/rebuild changed radiance');
    }
    const map = await api.readOcclusionMap(Math.floor(width / 2), Math.floor(stats.height / 2));
    runs.push({ mode, stats, rmse: Math.sqrt(sum / pixels.length), maxDelta, map });
  }
  const before = api.stats();
  const diffuse = await api.render({ samples: 8, bounces: 3 });
  if (diffuse.mapDispatches !== before.mapDispatches)
    throw Error('Diffuse budget rebuilt the atlas');
  if (!(await api.readRadiance()).every(Number.isFinite))
    throw Error('Nonfinite atlas diffuse paths');
  const rays = await api.render({ shadowMode: 'rays', samples: 64 * cameras, bounces: 1 });
  const final = await api.render({
    shadowMode: 'atlas-map',
    atlasCandidates: 64,
    samples: 8,
    bounces: 3,
  });
  return { scene, width, cameras, adapter: api.adapter, runs, diffuse, rays, final };
}

// Isolate scheduling on full tendrils. Call in an otherwise idle native browser.
export async function compareAtlasScheduling(width = 512, cameras = 4, compareCompaction = false) {
  const api = window.spike;
  await api.render({
    shadowMode: 'rays',
    samples: 1,
    bounces: 1,
    seed: 0,
    shadows: true,
    lightRadius: 0.5,
    traversal: 'bvh',
    shadowTraversal: 'any-hit',
    cameraSamples: cameras,
    shadowSamples: 1,
    mapSize: 8,
    atlasCandidates: 64,
    atlasCompaction: false,
    rasterBatch: 'triangles',
    gpuTiming: true,
  });
  await api.selectScene('tendrils');
  await api.setResolution(128);
  await api.idle();
  const variants = compareCompaction
    ? [
        { mapBatching: true, atlasCompaction: false },
        { mapBatching: true, atlasCompaction: true },
      ]
    : [
        { mapBatching: false, atlasCompaction: false },
        { mapBatching: true, atlasCompaction: false },
      ];
  for (const variant of variants) await api.render({ shadowMode: 'atlas-map', ...variant });
  await api.render({ shadowMode: 'raster-map', mapBatching: true });
  await api.setResolution(width);
  await api.idle();
  const software = api.stats();
  const runs = [];
  let reference;
  let counts;
  let masks;
  for (const variant of [...variants, ...variants]) {
    const stats = await api.render({ shadowMode: 'atlas-map', ...variant });
    if (stats.mapPreparation.reused) throw Error('Scheduling comparison reused maps');
    const pixels = await api.readRadiance();
    if (!pixels.every(Number.isFinite)) throw Error('Nonfinite scheduling image');
    reference ??= pixels;
    if (pixels.some((v, i) => v !== reference[i])) throw Error('Scheduling changed image');
    const atlas = stats.mapPreparation.atlas;
    counts ??= [atlas.candidates, atlas.triangles];
    if (counts[0] !== atlas.candidates || counts[1] !== atlas.triangles)
      throw Error('Scheduling changed candidate/fan work');
    const maps = [];
    for (let camera = 0; camera < cameras; camera++)
      for (const x of [0.25, 0.5, 0.75]) {
        const m = await api.readOcclusionMap(
          Math.floor(width * x),
          Math.floor(stats.height * 0.5),
          camera,
        );
        maps.push({ bits: m.bits, radiance: m.radiance, candidates: m.candidates });
      }
    masks ??= JSON.stringify(maps);
    if (JSON.stringify(maps) !== masks) throw Error('Scheduling changed per-camera maps');
    runs.push({ ...variant, stats });
    window.atlasSchedulingProgress = { adapter: api.adapter, software, runs };
  }
  const before = api.stats();
  const diffuse = await api.render({ samples: 8, bounces: 3 });
  if (!diffuse.mapPreparation.reused || diffuse.mapDispatches !== before.mapDispatches)
    throw Error('Diffuse rebuilt scheduled atlas');
  if (!(await api.readRadiance()).every(Number.isFinite)) throw Error('Nonfinite diffuse image');
  return { adapter: api.adapter, software, runs, diffuse };
}

// Compare geometry preparation versus fixed-function clipping, preserving light/camera work.
export async function compareAtlasClipping(width = 512, cameras = 4) {
  const api = window.spike;
  await api.render({
    shadowMode: 'rays',
    samples: 1,
    bounces: 1,
    seed: 0,
    shadows: true,
    lightRadius: 0.5,
    traversal: 'bvh',
    shadowTraversal: 'any-hit',
    cameraSamples: cameras,
    shadowSamples: 1,
    mapSize: 8,
    atlasCandidates: 64,
    atlasCompaction: false,
    mapBatching: true,
    rasterBatch: 'triangles',
    gpuTiming: true,
  });
  if (!api.stats().atlasHardwareClipping)
    throw Error('Native clipping benchmark requires clip-distances');
  await api.selectScene('tendrils');
  await api.setResolution(128);
  await api.idle();
  const freshHardware = await api.render({ shadowMode: 'atlas-map', atlasClipping: 'hardware' });
  if (freshHardware.mapPreparation.atlas.outputBytes !== 4096 * 64 * 8)
    throw Error('Hardware output is not pairs');
  await api.render({ atlasClipping: 'compute' });
  await api.render({ shadowMode: 'raster-map' });
  await api.setResolution(width);
  await api.idle();
  const software = api.stats();
  const softwarePixels = await api.readRadiance();
  const runs = [];
  const images = new Map();
  const work = new Map();
  const maps = new Map();
  for (const atlasClipping of ['compute', 'hardware', 'compute', 'hardware']) {
    const stats = await api.render({ shadowMode: 'atlas-map', atlasClipping });
    if (stats.mapPreparation.reused) throw Error('Clipping comparison reused maps');
    const pixels = await api.readRadiance();
    if (!pixels.every(Number.isFinite)) throw Error('Nonfinite clipping image');
    const previous = images.get(atlasClipping);
    if (previous && pixels.some((v, i) => v !== previous[i]))
      throw Error('Clipping rebuild changed image');
    images.set(atlasClipping, pixels);
    const a = stats.mapPreparation.atlas;
    const counts = [a.candidates, a.triangles];
    const priorWork = work.get(atlasClipping);
    if (priorWork && counts.some((v, i) => v !== priorWork[i]))
      throw Error('Clipping rebuild changed work');
    work.set(atlasClipping, counts);
    if (atlasClipping === 'hardware' && a.triangles !== a.candidates)
      throw Error('Not one input triangle per pair');
    const inspected = [];
    for (let camera = 0; camera < cameras; camera++)
      for (const x of [0.25, 0.5, 0.75]) {
        const m = await api.readOcclusionMap(
          Math.floor(width * x),
          Math.floor(stats.height * 0.5),
          camera,
        );
        inspected.push({ bits: m.bits, radiance: m.radiance, candidates: m.candidates });
      }
    const priorMaps = maps.get(atlasClipping);
    const serialized = JSON.stringify(inspected);
    if (priorMaps && serialized !== priorMaps)
      throw Error('Clipping rebuild changed inspected maps');
    maps.set(atlasClipping, serialized);
    const difference = (reference) => {
      let sum = 0;
      let max = 0;
      for (let i = 0; i < pixels.length; i++) {
        const d = Math.abs(pixels[i] - reference[i]);
        sum += d * d;
        max = Math.max(max, d);
      }
      return { rmse: Math.sqrt(sum / pixels.length), max };
    };
    runs.push({
      atlasClipping,
      stats,
      softwareDifference: difference(softwarePixels),
      fanDifference: images.has('compute') ? difference(images.get('compute')) : null,
    });
    window.atlasClippingProgress = { adapter: api.adapter, freshHardware, software, runs };
  }
  const before = api.stats();
  const diffuse = await api.render({ samples: 8, bounces: 3 });
  if (!diffuse.mapPreparation.reused || diffuse.mapDispatches !== before.mapDispatches)
    throw Error('Diffuse rebuilt clip maps');
  if (!(await api.readRadiance()).every(Number.isFinite)) throw Error('Nonfinite diffuse clipping');
  document.querySelector('#samples').value = '8';
  document.querySelector('#bounces').value = '3';
  return { adapter: api.adapter, freshHardware, software, runs, diffuse };
}
