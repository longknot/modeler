import { compare } from './photon-benchmark.mjs';
export async function benchmarkPhotonGather(width = 256) {
  const a = window.spike;
  const rows = [];
  const equivalence = [];
  await a.render({
    causticMode: 'paths',
    photonGather: 'reference',
    denoise: false,
    samples: 1,
    bounces: 3,
    indirectMode: 'paths',
    shadowMode: 'rays',
    gpuTiming: true,
  });
  await a.selectScene('ball-mirrors');
  await a.setResolution(width);
  await a.render({ samples: 1024, seed: 321 });
  const reference = await a.readRadiance();
  for (const scene of ['ball-mirrors', 'balls-8', 'balls-64']) {
    window.gatherProgress = scene;
    await a.selectScene(scene);
    const images = {};
    for (const mode of ['reference', 'indexed', 'fixed', 'cached']) {
      window.gatherProgress = `${scene} ${mode}`;
      await a.render({
        photonGather: mode,
        causticMode: 'photons',
        photonBudget: 65536,
        photonRadius: 0.2,
        samples: 1,
        seed: 17,
        gpuTiming: true,
      });
      const cold = a.stats();
      const stats = await a.render({ samples: 16 });
      const image = await a.readRadiance();
      images[mode] = image;
      if (!image.every(Number.isFinite)) throw Error('Invalid gather benchmark');
      const profile = await a.profilePhotonGather();
      const off = await a.render({ gpuTiming: false });
      rows.push({
        scene,
        mode,
        compute: stats.timings.compute,
        elapsedMs: stats.elapsedMs,
        timingOffElapsedMs: off.elapsedMs,
        gatherProfile: profile,
        gathered: stats.photonCaustics.gathered,
        viewCold: cold.photonCaustics.gathered,
        photonCache: stats.photonCaustics,
        quality: scene === 'ball-mirrors' ? compare(image, reference) : null,
      });
    }
    const difference = (one, two) =>
      one.reduce((maximum, v, i) => Math.max(maximum, Math.abs(v - two[i])), 0);
    equivalence.push({
      scene,
      flatIndexed: difference(images.reference, images.indexed),
      fixedCached: difference(images.fixed, images.cached),
    });
  }
  return {
    result: 'PASS',
    adapter: a.adapter,
    width,
    height: Math.round(width * 0.75),
    rows,
    equivalence,
  };
}

export async function repeatGatherTiming() {
  const a = window.spike;
  const rows = [];
  await a.render({
    causticMode: 'paths',
    photonGather: 'reference',
    samples: 1,
    denoise: false,
    indirectMode: 'paths',
    bounces: 3,
  });
  await a.selectScene('balls-64');
  await a.setResolution(256);
  for (const mode of ['reference', 'indexed', 'fixed', 'cached'])
    await a.render({
      causticMode: 'photons',
      photonGather: mode,
      photonBudget: 65536,
      samples: 64,
      seed: 17,
      gpuTiming: true,
    });
  for (let round = 0; round < 3; round++)
    for (const mode of round % 2
      ? ['cached', 'fixed', 'indexed', 'reference']
      : ['reference', 'indexed', 'fixed', 'cached']) {
      const result = await a.render({ photonGather: mode, samples: 64 });
      rows.push({
        round,
        mode,
        compute: result.timings.compute,
        elapsedMs: result.elapsedMs,
        gathered: result.photonCaustics.gathered,
      });
    }
  return { result: 'PASS', adapter: a.adapter, rows };
}
