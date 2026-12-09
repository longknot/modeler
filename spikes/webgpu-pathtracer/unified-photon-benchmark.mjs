import { compare } from './photon-benchmark.mjs';
export async function benchmarkUnifiedPhotons(width = 256) {
  const a = window.spike;
  const rows = [];
  window.unifiedProgress = 'start';
  await a.render({
    causticMode: 'paths',
    photonGather: 'indexed',
    samples: 1,
    bounces: 8,
    denoise: false,
    shadowMode: 'rays',
    indirectMode: 'paths',
    gpuTiming: true,
  });
  for (const scene of ['tendrils-mirrors', 'tendrils-mixed']) {
    await a.selectScene(scene);
    await a.setResolution(width);
    window.unifiedProgress = `${scene} full1024 reference`;
    await a.render({
      causticMode: 'unified-paths',
      samples: 1024,
      seed: 321,
      photonGather: 'cached',
    });
    const reference = await a.readRadiance();
    let virtualReference;
    if (scene === 'tendrils-mirrors') {
      window.unifiedProgress = '64strata planar reference';
      await a.render({ causticMode: 'planar-cached-only', planarSamples: 64, samples: 4 });
      virtualReference = await a.readRadiance();
    }
    for (const seed of [0, 1]) {
      const variants = [
        ['unified-paths', 65536, 0.1],
        ...(scene === 'tendrils-mirrors' ? [['planar-cached', 65536, 0.1]] : []),
        ['unified-photons', 65536, 0.1],
        ['unified-photons', 65536, 0.2],
        ['unified-photons', 262144, 0.1],
      ];
      for (const [mode, budget, radius] of variants) {
        window.unifiedProgress = `${scene} ${mode} ${seed} ${budget} ${radius}`;
        const stats = await a.render({
          causticMode: mode,
          samples: 16,
          seed,
          photonBudget: budget,
          photonRadius: radius,
          planarSamples: 4,
          photonGather: 'cached',
        });
        const image = await a.readRadiance();
        let caustics;
        if (virtualReference) {
          const isolated =
            mode === 'unified-paths'
              ? 'unified-path-only'
              : mode === 'planar-cached'
                ? 'planar-cached-only'
                : 'unified-photon-only';
          await a.render({ causticMode: isolated });
          caustics = compare(await a.readRadiance(), virtualReference);
        }
        rows.push({
          scene,
          seed,
          mode,
          budget,
          radius,
          quality: compare(image, reference),
          caustics,
          elapsedMs: stats.elapsedMs,
          compute: stats.timings.compute,
          photons: mode === 'unified-photons' ? stats.photonCaustics : null,
          planar: mode === 'planar-cached' ? stats.planarLighting : null,
        });
      }
    }
  }
  window.unifiedProgress = 'warm reuse';
  await a.render({
    causticMode: 'unified-photons',
    photonBudget: 65536,
    photonRadius: 0.1,
    seed: 0,
    samples: 16,
  });
  const reused = await a.render({ samples: 64 });
  window.unifiedProgress = 'complete';
  return {
    result: 'PASS',
    adapter: a.adapter,
    width,
    height: Math.round(width * 0.75),
    rows,
    reused,
  };
}
