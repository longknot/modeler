// Diagnostic reference has finite samples; errors/outliers are comparisons, not ground truth.
export function compare(image, reference) {
  let squared = 0;
  let energy = 0;
  let total = 0;
  let refTotal = 0;
  let outliers = 0;
  let maxPositive = 0;
  for (let p = 0; p < image.length; p += 4) {
    let l = 0;
    let r = 0;
    for (let c = 0; c < 3; c++) {
      const v = image[p + c];
      const ref = reference[p + c];
      squared += (v - ref) ** 2;
      energy += ref ** 2;
      l += v * [0.2126, 0.7152, 0.0722][c];
      r += ref * [0.2126, 0.7152, 0.0722][c];
    }
    total += l;
    refTotal += r;
    if (l > 4 * r && l - r > 0.5) outliers++;
    maxPositive = Math.max(maxPositive, l - r);
  }
  return {
    relativeRmse: Math.sqrt(squared / Math.max(1e-20, energy)),
    outliers,
    maxPositive,
    meanLuminance: total / (image.length / 4),
    referenceMean: refTotal / (image.length / 4),
  };
}
export async function benchmarkPhotons(width = 256) {
  const a = window.spike;
  const quality = [];
  const scaling = [];
  window.photonBenchProgress = 'reference';
  await a.render({
    causticMode: 'paths',
    indirectMode: 'paths',
    denoise: false,
    samples: 1,
    shadowMode: 'rays',
    bounces: 3,
    gpuTiming: true,
  });
  await a.selectScene('ball-mirrors');
  await a.setResolution(width);
  await a.render({ samples: 1024, seed: 321, causticMode: 'paths' });
  const reference = await a.readRadiance();
  await a.render({ causticMode: 'path-only' });
  const causticReference = await a.readRadiance();
  for (const seed of [0, 1])
    for (const mode of ['paths', 'photons']) {
      window.photonBenchProgress = `quality ${seed} ${mode}`;
      const stats = await a.render({
        causticMode: mode,
        samples: 16,
        seed,
        photonBudget: 65536,
        photonRadius: 0.2,
      });
      const image = await a.readRadiance();
      await a.render({ causticMode: mode === 'paths' ? 'path-only' : 'photon-only' });
      const isolated = await a.readRadiance();
      quality.push({
        seed,
        mode,
        full: compare(image, reference),
        caustics: compare(isolated, causticReference),
        elapsedMs: stats.elapsedMs,
        compute: stats.timings.compute,
        cache: stats.photonCaustics,
      });
    }
  await a.setResolution(128);
  for (const [scene, count] of [
    ['ball-mirrors', 1],
    ['balls-8', 8],
    ['balls-64', 64],
  ]) {
    window.photonBenchProgress = `scaling ${count}`;
    await a.render({ causticMode: 'paths', samples: 1 });
    await a.selectScene(scene);
    for (const [policy, budget] of [
      ['fixed-total', 16384],
      ['per-ball', count * 2048],
    ]) {
      const stats = await a.render({
        causticMode: 'photons',
        photonBudget: budget,
        seed: 7,
        samples: 4,
        photonRadius: 0.2,
      });
      const image = await a.readRadiance();
      if (!image.every(Number.isFinite)) throw Error('Invalid scaling radiance');
      scaling.push({
        scene,
        count,
        policy,
        budget,
        elapsedMs: stats.elapsedMs,
        compute: stats.timings.compute,
        cache: stats.photonCaustics,
      });
    }
  }
  window.photonBenchProgress = 'complete';
  return {
    result: 'PASS',
    adapter: a.adapter,
    width,
    height: Math.round(width * 0.75),
    quality,
    scaling,
  };
}
