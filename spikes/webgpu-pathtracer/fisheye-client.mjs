export async function benchmarkFisheye() {
  const a = window.spike;
  const { compare } = await import('./photon-benchmark.mjs');
  await a.render({ indirectMode: 'paths', causticMode: 'paths', samples: 1, denoise: false });
  await a.selectScene('tendrils-reflective');
  await a.setResolution(128);
  await a.render({ causticMode: 'mesh-paths', samples: 1024, seed: 321, bounces: 8 });
  const reference = await a.readRadiance();
  const rows = [];
  for (const projection of ['cube', 'fisheye'])
    for (const size of [8, 16]) {
      const s = await a.render({
        indirectMode: 'hemisphere-maps',
        causticMode: 'mesh-photons',
        photonBudget: 65536,
        photonRadius: 0.2,
        hemisphereProjection: projection,
        hemisphereSize: size,
        hemisphereGeometry: 'patches',
        hemisphereExtent: 0.4,
        samples: 16,
        seed: 0,
        gpuTiming: true,
      });
      const image = await a.readRadiance();
      if (!image.every(Number.isFinite)) throw Error('Nonfinite fisheye');
      rows.push({
        projection,
        size,
        elapsedMs: s.elapsedMs,
        quality: compare(image, reference),
        cache: s.hemispheres,
      });
      if (rows.length > 1 && !s.hemispheres.sourceReused)
        throw Error('Projection/size rebuilt source lighting');
    }
  const before = a.stats().hemispheres.viewBuilds;
  const warm = await a.render({ samples: 64 });
  if (!warm.hemispheres.viewReused || warm.hemispheres.viewBuilds !== before)
    throw Error('Fisheye samples rebuilt maps');
  return { result: 'PASS', rows, warmMs: warm.elapsedMs };
}
