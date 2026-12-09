export async function checkSceneMaps() {
  const { SCENES } = await import('./scenes.ts');
  const a = window.spike;
  const rows = [];
  await a.render({
    indirectMode: 'paths',
    causticMode: 'paths',
    photonGather: 'indexed',
    samples: 1,
    photonBudget: 512,
    hemisphereProjection: 'fisheye',
    hemisphereSize: 8,
    denoise: false,
    shadowMode: 'rays',
  });
  await a.setResolution(64);
  for (const [scene, preset] of Object.entries(SCENES)) {
    await a.selectScene(scene);
    const select = document.querySelector('#indirect-mode');
    if (select.querySelector('[value="hemisphere-maps"]').disabled)
      throw Error(`Maps disabled ${scene}`);
    select.value = 'hemisphere-maps';
    select.dispatchEvent(new Event('change'));
    await a.idle();
    const expected = preset.mirrors || preset.mirrorBalls ? 'mesh-photons' : 'paths';
    if (a.stats().causticMode !== expected) throw Error(`Wrong automatic lighting ${scene}`);
    const s = await a.render({
      hemisphereProjection: 'fisheye',
      hemisphereSize: 8,
      hemisphereGeometry: 'patches',
      hemisphereExtent: 0.4,
      photonBudget: 512,
      samples: 4,
      bounces: 8,
      gpuTiming: false,
    });
    const image = await a.readRadiance();
    if (!image.every(Number.isFinite) || !image.some((v) => v > 0))
      throw Error(`Bad image ${scene}`);
    if (s.hemispheres.viewBytes !== 64 * 48 * 32 || s.hemispheres.scratchBytes !== 0)
      throw Error(`Bad cache ${scene}`);
    rows.push({
      scene,
      triangles: s.triangles,
      balls: s.balls,
      patches: s.hemispheres.diffusePatches,
      mirrors: s.hemispheres.mirrorProxies,
      mode: s.causticMode,
    });
  }
  return { result: 'PASS', rows };
}
