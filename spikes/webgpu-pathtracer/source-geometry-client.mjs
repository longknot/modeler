export async function checkSourceGeometry() {
  const a = window.spike;
  const check = (v, m) => {
    if (!v) throw Error(m);
  };
  await a.render({ indirectMode: 'paths', causticMode: 'paths', samples: 1, gpuTiming: false });
  await a.selectScene('boxes');
  await a.render({
    indirectMode: 'hemisphere-maps',
    hemisphereGeometry: 'source',
    hemisphereExtent: 0.4,
    hemisphereProjection: 'pyramid',
    hemisphereSize: 8,
    samples: 4,
    bounces: 8,
    hemisphereIsolate: true,
  });
  const rows = [];
  for (const projection of ['cube', 'fisheye', 'fisheye-bounds', 'pyramid']) {
    const s = await a.render({ hemisphereProjection: projection });
    const h = s.hemispheres;
    check(
      h.sourceTriangles === 28 &&
        h.diffusePatches === 28 &&
        h.mirrorProxies === 0 &&
        h.collapsedClusters === 0,
      'Source boxes were changed',
    );
    const rgb = await a.readRadiance();
    check(
      rgb.every(Number.isFinite) && rgb.some((v, i) => i % 4 !== 3 && v > 0),
      'Source output invalid',
    );
    check(!h.scratchBytes, 'Source scratch leak');
    rows.push({ projection, cache: h });
  }
  const warm = await a.render({ hemisphereExtent: 0.2 });
  check(
    warm.hemispheres.sourceReused && warm.hemispheres.viewReused,
    'Source detail invalidated cache',
  );
  check(document.querySelector('#hemisphere-extent').disabled, 'Source detail control enabled');
  const medium = await a.render({ hemisphereGeometry: 'patches' });
  check(
    medium.hemispheres.diffusePatches > 28 && !medium.hemispheres.sourceReused,
    'Medium did not restore subdivisions',
  );
  check(!document.querySelector('#hemisphere-extent').disabled, 'Medium detail control disabled');
  return { result: 'PASS', rows, medium: medium.hemispheres.diffusePatches };
}
