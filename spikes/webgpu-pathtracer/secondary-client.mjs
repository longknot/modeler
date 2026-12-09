export async function checkSecondaryCache() {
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
  await a.selectScene('tendrils-mirrors-preview');
  await a.setResolution(64);
  const off = await a.render({
    indirectMode: 'hemisphere-maps',
    causticMode: 'mesh-photons',
    hemisphereProjection: 'fisheye',
    hemisphereSize: 8,
    hemisphereMirrors: false,
    photonBudget: 512,
    samples: 4,
    bounces: 8,
  });
  const image = await a.readRadiance();
  const on = await a.render({ hemisphereMirrors: true });
  check(
    on.hemispheres.sourceBuilds === off.hemispheres.sourceBuilds && on.hemispheres.sourceReused,
    'Toggle rebuilt source',
  );
  check(
    on.hemispheres.viewBuilds === off.hemispheres.viewBuilds + 1,
    'Toggle did not rebuild view',
  );
  const warm = await a.render({ samples: 8 });
  check(warm.hemispheres.viewReused, 'Samples rebuilt secondary view');
  await a.render({ hemisphereMirrors: false, samples: 4 });
  const restored = await a.readRadiance();
  check(
    image.every((v, i) => v === restored[i]),
    'Off reference changed',
  );
  const active = a.render({ hemisphereMirrors: true });
  for (let i = 0; i < 2000; i++) {
    const s = a.stats().hemispheres;
    if (s.phase === 'maps' && s.completedBatches > 0) break;
    await new Promise((r) => setTimeout(r, 1));
  }
  check(a.stats().hemispheres.phase === 'maps', 'Missed active secondary view');
  a.dispose();
  let rejected = false;
  try {
    await active;
  } catch {
    rejected = true;
  }
  check(
    rejected &&
      !a.stats().available &&
      !a.stats().hemispheres.scratchBytes &&
      !a.stats().hemispheres.secondaryBytes,
    'Secondary dispose leaked',
  );
  return { result: 'PASS', off: off.hemispheres, on: on.hemispheres };
}
