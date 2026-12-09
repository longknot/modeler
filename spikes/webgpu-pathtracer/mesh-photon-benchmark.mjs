import { compare } from './photon-benchmark.mjs';
export async function benchmarkMeshPhotons(width = 256) {
  const a = window.spike;
  const rows = [];
  window.meshProgress = 'start';
  await a.render({
    causticMode: 'paths',
    photonGather: 'indexed',
    denoise: false,
    shadowMode: 'rays',
    indirectMode: 'paths',
    samples: 1,
    bounces: 8,
    gpuTiming: true,
  });
  await a.selectScene('tendrils-reflective');
  await a.setResolution(width);
  window.meshProgress = '1024sample reference';
  await a.render({ causticMode: 'mesh-paths', samples: 1024, seed: 321 });
  const reference = await a.readRadiance();
  for (const seed of [0, 1]) {
    window.meshProgress = `path ${seed}`;
    const path = await a.render({ samples: 16, seed });
    const image = await a.readRadiance();
    rows.push({
      mode: 'paths',
      seed,
      quality: compare(image, reference),
      elapsedMs: path.elapsedMs,
      compute: path.timings.compute,
    });
    for (const budget of [65536, 262144])
      for (const radius of [0.1, 0.2]) {
        window.meshProgress = `photons ${seed} ${budget} ${radius}`;
        const stats = await a.render({
          causticMode: 'mesh-photons',
          photonGather: 'cached',
          photonBudget: budget,
          photonRadius: radius,
        });
        rows.push({
          mode: 'photons',
          seed,
          budget,
          radius,
          quality: compare(await a.readRadiance(), reference),
          elapsedMs: stats.elapsedMs,
          compute: stats.timings.compute,
          cache: stats.photonCaustics,
        });
      }
    await a.render({ causticMode: 'mesh-paths' });
  }
  window.meshProgress = 'warm reuse';
  await a.render({
    causticMode: 'mesh-photons',
    seed: 0,
    photonBudget: 65536,
    photonRadius: 0.2,
    samples: 16,
  });
  const reused = await a.render({ samples: 64 });
  window.meshProgress = 'complete';
  return {
    result: 'PASS',
    adapter: a.adapter,
    width,
    height: Math.round(width * 0.75),
    rows,
    reused,
  };
}

export async function measureMeshCaustics() {
  const a = window.spike;
  const mean = (image) => {
    let sum = 0;
    for (let p = 0; p < image.length; p += 4)
      sum += 0.2126 * image[p] + 0.7152 * image[p + 1] + 0.0722 * image[p + 2];
    return sum / (image.length / 4);
  };
  await a.render({
    causticMode: 'paths',
    photonGather: 'indexed',
    samples: 1,
    bounces: 8,
    denoise: false,
    indirectMode: 'paths',
    shadowMode: 'rays',
    gpuTiming: false,
  });
  await a.selectScene('tendrils-reflective');
  await a.setResolution(256);
  await a.render({ causticMode: 'mesh-path-only', samples: 1024, seed: 321 });
  const reference = await a.readRadiance();
  const rows = [];
  for (const seed of [0, 1])
    for (const radius of [0.1, 0.2]) {
      await a.render({
        causticMode: 'mesh-photon-only',
        photonGather: 'cached',
        samples: 4,
        seed,
        photonBudget: 65536,
        photonRadius: radius,
      });
      const image = await a.readRadiance();
      rows.push({ seed, radius, mean: mean(image), quality: compare(image, reference) });
    }
  return { result: 'PASS', referenceMean: mean(reference), rows };
}
