export async function checkCoverage() {
  const a = window.spike;
  const check = (v, m) => {
    if (!v) throw Error(m);
  };
  await a.render({
    indirectMode: 'paths',
    causticMode: 'paths',
    samples: 1,
    denoise: false,
    photonGather: 'indexed',
  });
  await a.selectScene('tendrils-mirrors');
  await a.setResolution(128);
  const rows = [];
  for (const projection of ['cube', 'fisheye', 'fisheye-bounds']) {
    const s = await a.render({
      indirectMode: 'hemisphere-maps',
      causticMode: 'mesh-photons',
      photonBudget: 512,
      samples: 4,
      bounces: 8,
      hemisphereSize: 8,
      hemisphereProjection: projection,
      hemisphereIsolate: false,
      hemisphereOriginalNormals: false,
      hemisphereMirrors: false,
    });
    const image = await a.readRadiance();
    check(
      image.every(Number.isFinite) && image.some((v, i) => i % 4 !== 3 && v > 0),
      'Invalid coverage RGB',
    );
    check(!s.hemispheres.scratchBytes, 'Coverage scratch leak');
    if (rows.length) check(s.hemispheres.sourceReused, 'Projection rebuilt source');
    rows.push({ projection, cache: s.hemispheres, elapsed: s.elapsedMs });
  }
  const before = a.stats().hemispheres.viewBuilds;
  const warm = await a.render({ samples: 8 });
  check(
    warm.hemispheres.viewReused && warm.hemispheres.viewBuilds === before,
    'Samples rebuilt coverage map',
  );
  let rejected = false;
  try {
    await a.render({ hemisphereProjection: 'unknown' });
  } catch {
    rejected = true;
  }
  check(rejected, 'Invalid projection accepted');
  const pending = a.render({ hemisphereSize: 16 });
  for (let i = 0; i < 2000; i++) {
    const s = a.stats().hemispheres;
    if (s.phase === 'maps' && s.completedBatches > 0) break;
    await new Promise((r) => setTimeout(r, 1));
  }
  check(a.stats().hemispheres.phase === 'maps', 'Missed active coverage view');
  a.dispose();
  let stopped = false;
  try {
    await pending;
  } catch {
    stopped = true;
  }
  check(
    stopped &&
      !a.stats().available &&
      !a.stats().hemispheres.scratchBytes &&
      !a.stats().hemispheres.secondaryBytes,
    'Coverage dispose leaked',
  );
  return { result: 'PASS', rows };
}
