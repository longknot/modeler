export async function checkIsolateView() {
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
  await a.setResolution(65);
  const full = await a.render({
    indirectMode: 'hemisphere-maps',
    causticMode: 'mesh-photons',
    hemisphereProjection: 'fisheye',
    hemisphereSize: 8,
    hemisphereIsolate: false,
    hemisphereMirrors: false,
    hemisphereOriginalNormals: false,
    photonBudget: 512,
    samples: 4,
    bounces: 8,
  });
  const image = await a.readRadiance();
  const iso = await a.render({ hemisphereIsolate: true });
  const isolated = await a.readRadiance();
  check(
    isolated.every(Number.isFinite) && isolated.some((v, i) => i % 4 !== 3 && v > 0),
    'Isolate image finite/nonzero',
  );
  check(iso.hemispheres.viewBytes === 65 * 49 * 32, 'Odd-sized split bank bytes');
  check(
    iso.hemispheres.viewBuilds === full.hemispheres.viewBuilds &&
      iso.hemispheres.sourceBuilds === full.hemispheres.sourceBuilds &&
      iso.hemispheres.viewReused,
    'Display toggle rebuilt caches',
  );
  for (let p = 0; p < image.length; p += 4)
    for (let c = 0; c < 3; c++)
      check((isolated[p + c] ?? 0) <= (image[p + c] ?? 0) + 1e-5, 'Isolate exceeds full lighting');
  const back = await a.render({ hemisphereIsolate: false });
  const restored = await a.readRadiance();
  check(
    image.every((v, i) => v === restored[i]),
    'Full pixels changed after isolate',
  );
  check(back.hemispheres.viewReused, 'Full display rebuilt maps');
  await a.render({ hemisphereIsolate: true, hemisphereProjection: 'cube' });
  const cube = await a.readRadiance();
  check(
    cube.every(Number.isFinite) && cube.some((v, i) => i % 4 !== 3 && v > 0),
    'Cube isolate failed',
  );
  return {
    result: 'PASS',
    viewBytes: iso.hemispheres.viewBytes,
    full: full.hemispheres,
    isolated: iso.hemispheres,
  };
}
