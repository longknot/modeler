export async function checkHemispheres() {
  const a = window.spike;
  const check = (ok, m) => {
    if (!ok) throw Error(m);
  };
  await a.render({
    samples: 4,
    causticMode: 'paths',
    photonGather: 'indexed',
    indirectMode: 'paths',
    denoise: false,
    shadowMode: 'rays',
    bounces: 8,
  });
  await a.selectScene('tendrils-reflective-preview');
  await a.setResolution(64);
  const rows = [];
  const run = async (patch) => {
    const s = await a.render({ samples: 4, gpuTiming: true, ...patch });
    const image = await a.readRadiance();
    check(
      image.every(Number.isFinite) && image.some((v) => v > 0),
      'Finite nonzero hemisphere image',
    );
    rows.push({ patch, elapsed: s.elapsedMs, hemispheres: s.hemispheres });
    return { s, image };
  };
  const first = await run({
    indirectMode: 'hemisphere-maps',
    causticMode: 'mesh-photons',
    photonBudget: 2048,
    hemisphereSize: 8,
    hemisphereGeometry: 'patches',
    hemisphereExtent: 0.4,
  });
  check(first.s.hemispheres.viewBytes === 64 * 48 * 32, 'Bounded view bytes');
  check(
    document.querySelector('#photon-gather').disabled &&
      document.querySelector('#denoise').disabled,
    'Inapplicable controls disabled',
  );
  check(
    document.querySelector('#caustic-mode option[value="mesh-paths"]').disabled,
    'Unsupported caustic choice disabled',
  );
  check(first.s.hemispheres.scratchBytes === 0, 'Scratch released');
  const reused = await run({ samples: 8 });
  check(reused.s.hemispheres.viewReused && reused.s.hemispheres.sourceReused, 'Sample-count reuse');
  const resized = await run({ hemisphereSize: 16 });
  check(
    resized.s.hemispheres.sourceReused && !resized.s.hemispheres.viewReused,
    'Resolution only rebuilds view',
  );
  const budget = await run({ bounces: 3 });
  check(
    budget.s.hemispheres.sourceReused && !budget.s.hemispheres.viewReused,
    'Budget only rebuilds view',
  );
  const bounds = await run({ hemisphereGeometry: 'bounds', bounces: 8 });
  check(!bounds.s.hemispheres.sourceReused, 'Geometry changes rebuild lighting');
  for (const patch of [
    { denoise: true },
    { causticMode: 'mesh-paths' },
    { hemisphereSize: 12 },
    { shadowMode: 'raster-map' },
  ]) {
    let rejected = false;
    try {
      await a.render(patch);
    } catch {
      rejected = true;
    }
    check(rejected, 'Invalid hemisphere combination rejected');
  }
  const beforeOrbit = a.stats().hemispheres.sourceBuilds;
  a.orbit(0.07, -0.04);
  await a.idle();
  check(
    a.stats().hemispheres.sourceReused && a.stats().hemispheres.sourceBuilds === beforeOrbit,
    'Orbit reuses world lighting',
  );
  const builds = a.stats().hemispheres.viewBuilds;
  const pending = a.render({ hemisphereSize: 8 });
  for (let i = 0; i < 2000; i++) {
    const s = a.stats().hemispheres;
    if (s.phase === 'maps' && s.completedBatches > 0) break;
    await new Promise((r) => setTimeout(r, 1));
  }
  check(a.stats().hemispheres.phase === 'maps', 'Active map setup observed');
  await Promise.all([pending, a.render({ hemisphereSize: 16 })]);
  check(
    a.stats().hemispheres.viewBuilds === builds,
    'Cancelled map did not publish; previous view reused',
  );
  check(a.stats().hemispheres.scratchBytes === 0, 'Cancelled map scratch released');
  await a.render({ indirectMode: 'paths', causticMode: 'mesh-paths', samples: 4 });
  const original = await a.readRadiance();
  await a.render({ indirectMode: 'hemisphere-maps', causticMode: 'mesh-photons' });
  await a.render({ indirectMode: 'paths', causticMode: 'mesh-paths' });
  const restored = await a.readRadiance();
  check(
    original.every((v, i) => v === restored[i]),
    'Reference transport unchanged after hemisphere rendering',
  );
  await a.selectScene('boxes');
  check(
    a.stats().indirectMode === 'paths' && a.stats().causticMode === 'paths',
    'Scene exit restores reference modes',
  );
  return { result: 'PASS', rows };
}

export async function benchmarkHemispheres(width = 128, full = true) {
  const { compare } = await import('./photon-benchmark.mjs');
  const a = window.spike;
  const rows = [];
  await a.render({
    samples: 1,
    indirectMode: 'paths',
    causticMode: 'paths',
    photonGather: 'indexed',
    denoise: false,
    shadowMode: 'rays',
    bounces: 8,
  });
  await a.selectScene(full ? 'tendrils-reflective' : 'tendrils-reflective-preview');
  await a.setResolution(width);
  window.hemiProgress = 'reference';
  await a.render({ causticMode: 'mesh-paths', samples: 1024, seed: 321 });
  const reference = await a.readRadiance();
  for (const seed of [0, 1]) {
    window.hemiProgress = `paths ${seed}`;
    const path = await a.render({
      indirectMode: 'paths',
      causticMode: 'mesh-paths',
      samples: 16,
      seed,
    });
    rows.push({
      mode: 'paths',
      seed,
      elapsedMs: path.elapsedMs,
      quality: compare(await a.readRadiance(), reference),
    });
    window.hemiProgress = `photons ${seed}`;
    const photon = await a.render({
      indirectMode: 'paths',
      causticMode: 'mesh-photons',
      photonGather: 'cached',
      photonBudget: 65536,
      photonRadius: 0.2,
    });
    rows.push({
      mode: 'photons',
      seed,
      elapsedMs: photon.elapsedMs,
      quality: compare(await a.readRadiance(), reference),
    });
    for (const geometry of seed === 0
      ? ['patches', 'bounds', 'patches-8', 'patches-medium']
      : ['patches', 'bounds']) {
      window.hemiProgress = `hemisphere ${seed} ${geometry}`;
      const stats = await a.render({
        indirectMode: 'hemisphere-maps',
        hemisphereGeometry: geometry === 'bounds' ? 'bounds' : 'patches',
        hemisphereExtent: geometry === 'patches-medium' ? 0.2 : 0.4,
        hemisphereSize: geometry === 'patches-8' ? 8 : 16,
        samples: 16,
      });
      rows.push({
        mode: geometry,
        seed,
        elapsedMs: stats.elapsedMs,
        quality: compare(await a.readRadiance(), reference),
        cache: stats.hemispheres,
      });
    }
  }
  const reused = await a.render({ samples: 64 });
  window.hemiProgress = 'complete';
  return { result: 'PASS', adapter: a.adapter, width, full, rows, reused };
}

export async function checkHemisphereDisposal() {
  const a = window.spike;
  await a.render({ indirectMode: 'paths', causticMode: 'paths', samples: 1 });
  await a.selectScene('tendrils-reflective-preview');
  await a.setResolution(64);
  await a.render({
    indirectMode: 'hemisphere-maps',
    causticMode: 'mesh-photons',
    photonBudget: 512,
    hemisphereSize: 8,
    hemisphereExtent: 0.4,
    hemisphereGeometry: 'patches',
    samples: 4,
    denoise: false,
  });
  const pending = a.render({ hemisphereSize: 16 });
  for (let i = 0; i < 2000; i++) {
    const s = a.stats().hemispheres;
    if (s.phase === 'maps' && s.completedBatches > 0) break;
    await new Promise((r) => setTimeout(r, 1));
  }
  if (a.stats().hemispheres.phase !== 'maps') throw Error('Missed active map setup');
  a.dispose();
  let rejected = false;
  try {
    await pending;
  } catch {
    rejected = true;
  }
  if (
    !rejected ||
    a.stats().available ||
    a.stats().hemispheres.scratchBytes ||
    a.stats().hemispheres.viewBytes ||
    a.stats().hemispheres.sourceBytes
  )
    throw Error('Disposed map leaked/published');
  return { result: 'PASS' };
}
