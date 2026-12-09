import { compare } from './photon-benchmark.mjs';
/** Finite reference, deliberately independent seed; never a ground-truth accuracy claim. */
export async function benchmarkTendrilsBall(width = 256) {
  const a = window.spike;
  const rows = [];
  window.sphereProgress = 'start';
  await a.render({
    causticMode: 'paths',
    photonGather: 'indexed',
    indirectMode: 'paths',
    shadowMode: 'rays',
    samples: 1,
    bounces: 8,
    denoise: false,
    gpuTiming: true,
  });
  await a.selectScene('tendrils-ball');
  await a.render({ photonGather: 'fixed' });
  await a.setResolution(width);
  window.sphereProgress = '1024spp full reference';
  await a.render({ samples: 1024, seed: 321 });
  const reference = await a.readRadiance();
  await a.render({ causticMode: 'path-only' });
  const causticReference = await a.readRadiance();
  for (const seed of [0, 1]) {
    window.sphereProgress = `paths ${seed}`;
    const paths = await a.render({ causticMode: 'paths', samples: 16, seed });
    const pathImage = await a.readRadiance();
    await a.render({ causticMode: 'path-only' });
    const pathCaustics = await a.readRadiance();
    rows.push({
      seed,
      mode: 'paths',
      quality: compare(pathImage, reference),
      caustics: compare(pathCaustics, causticReference),
      elapsedMs: paths.elapsedMs,
      compute: paths.timings.compute,
    });
    for (const budget of [65536, 262144])
      for (const radius of [0.1, 0.2]) {
        window.sphereProgress = `cached ${seed} ${budget} ${radius}`;
        const stats = await a.render({
          causticMode: 'photons',
          photonGather: 'cached',
          photonBudget: budget,
          photonRadius: radius,
        });
        const image = await a.readRadiance();
        await a.render({ causticMode: 'photon-only' });
        const caustics = await a.readRadiance();
        rows.push({
          seed,
          mode: 'cached',
          budget,
          radius,
          quality: compare(image, reference),
          caustics: compare(caustics, causticReference),
          elapsedMs: stats.elapsedMs,
          compute: stats.timings.compute,
          cache: stats.photonCaustics,
        });
      }
  }
  window.sphereProgress = 'warm reuse';
  const warm = await a.render({
    causticMode: 'photons',
    photonBudget: 65536,
    photonRadius: 0.1,
    seed: 0,
    samples: 16,
  });
  const reused = await a.render({ samples: 64 });
  window.sphereProgress = 'complete';
  return {
    result: 'PASS',
    adapter: a.adapter,
    width,
    height: Math.round(width * 0.75),
    rows,
    warm,
    reused,
  };
}
