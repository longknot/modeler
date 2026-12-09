export async function checkOriginalNormalsCache() {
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
    hemisphereOriginalNormals: false,
    photonBudget: 512,
    samples: 4,
    bounces: 8,
  });
  const image = await a.readRadiance();
  const on = await a.render({ hemisphereOriginalNormals: true });
  check(
    on.hemispheres.sourceBuilds === off.hemispheres.sourceBuilds + 1,
    'Original source not rebuilt',
  );
  check(
    on.hemispheres.diffusePatches === off.hemispheres.diffusePatches &&
      on.hemispheres.mirrorProxies === off.hemispheres.mirrorProxies,
    'Geometry changed',
  );
  check(!on.hemispheres.scratchBytes, 'Sample scratch leaked');
  const warm = await a.render({ samples: 8 });
  check(warm.hemispheres.viewReused && warm.hemispheres.sourceReused, 'Original cache not reused');
  await a.render({ hemisphereOriginalNormals: false, samples: 4 });
  const restored = await a.readRadiance();
  check(
    image.every((v, i) => v === restored[i]),
    'Original off pixels changed',
  );
  const pending = a.render({ hemisphereOriginalNormals: true });
  for (let i = 0; i < 2000; i++) {
    if (a.stats().hemispheres.scratchBytes) break;
    await new Promise((r) => setTimeout(r, 1));
  }
  check(a.stats().hemispheres.scratchBytes > 0, 'Missed source build');
  a.dispose();
  let rejected = false;
  try {
    await pending;
  } catch {
    rejected = true;
  }
  check(
    rejected && !a.stats().available && !a.stats().hemispheres.scratchBytes,
    'Original sample dispose leaked',
  );
  return { result: 'PASS' };
}
