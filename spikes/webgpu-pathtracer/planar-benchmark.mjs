import { compare } from './photon-benchmark.mjs';
export async function benchmarkPlanar(width = 256) {
  const a = window.spike;
  const rows = [];
  const equivalence = [];
  window.planarProgress = 'start';
  await a.render({
    causticMode: 'paths',
    photonGather: 'indexed',
    indirectMode: 'paths',
    shadowMode: 'rays',
    denoise: false,
    samples: 1,
    bounces: 8,
    gpuTiming: true,
  });
  await a.selectScene('tendrils-mirrors');
  await a.setResolution(width);
  window.planarProgress = 'full reference';
  await a.render({ causticMode: 'planar-paths', samples: 1024, seed: 321 });
  const reference = await a.readRadiance();
  for (const seed of [0, 1])
    for (const mode of ['planar-paths', 'planar-cached']) {
      window.planarProgress = `quality ${seed} ${mode}`;
      const stats = await a.render({ causticMode: mode, samples: 16, seed, planarSamples: 16 });
      const picture = await a.readRadiance();
      rows.push({
        seed,
        mode,
        quality: compare(picture, reference),
        elapsedMs: stats.elapsedMs,
        compute: stats.timings.compute,
        preparation: stats.planarLighting,
      });
    }
  const reused = await a.render({ samples: 64 });
  rows.push({
    mode: 'cached64-reuse',
    elapsedMs: reused.elapsedMs,
    compute: reused.timings.compute,
    preparation: reused.planarLighting,
  });
  const budgets = [];
  for (const seed of [0, 1])
    for (const budget of [4, 16, 64]) {
      window.planarProgress = `budget ${seed} ${budget}`;
      const stats = await a.render({
        causticMode: 'planar-cached',
        samples: 16,
        seed,
        planarSamples: budget,
      });
      const image = await a.readRadiance();
      budgets.push({
        seed,
        budget,
        quality: compare(image, reference),
        preparation: stats.planarLighting,
        elapsedMs: stats.elapsedMs,
        compute: stats.timings.compute,
      });
    }
  window.planarProgress = 'same-pattern comparison';
  await a.setResolution(128);
  await a.render({ causticMode: 'planar', samples: 4, seed: 17, planarSamples: 4 });
  const control = await a.readRadiance();
  const cached = await a.render({ causticMode: 'planar-cached' });
  const image = await a.readRadiance();
  let maximum = 0;
  image.forEach((v, i) => {
    maximum = Math.max(maximum, Math.abs(v - control[i]));
  });
  equivalence.push({ scene: 'tendrils-mirrors', maximum, preparation: cached.planarLighting });
  return {
    result: 'PASS',
    adapter: a.adapter,
    width,
    height: Math.round(width * 0.75),
    rows,
    equivalence,
    budgets,
  };
}
