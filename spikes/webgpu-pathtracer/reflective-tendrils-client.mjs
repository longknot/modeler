export async function checkReflectiveTendrils() {
  const a = window.spike;
  const check = (v, m) => {
    if (!v) throw Error(m);
  };
  const render = async (p) =>
    a.render(p).catch((e) => {
      throw Error(`${e} ${document.querySelector('#error').textContent}`);
    });
  const { prepareStudio } = await import('/spikes/webgpu-pathtracer/scenes.ts');
  const source = {
    positions: new Float32Array([0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1]),
    normals: new Float32Array(9),
    colors: new Float32Array(12).fill(0.2),
    weights: new Float32Array(12).fill(0.3),
    bones: new Uint16Array(3),
  };
  const plain = prepareStudio(source, true).buffers;
  const cards = prepareStudio(source, true, true).buffers;
  check(
    plain.positions.length === (3 + 12) * 4 && cards.positions.length === (3 + 24) * 4,
    'Wrong studio card counts',
  );
  for (const key of ['positions', 'normals', 'colors', 'weights', 'bones'])
    check(
      plain[key].every((v, i) => v === cards[key][i]),
      `Cards changed oldstudio ${key}`,
    );
  check(
    plain.colors[3 * 4] === Math.fround(0.65) && plain.colors[9 * 4] === Math.fround(0.55),
    'Default studio colors changed',
  );
  check(
    cards.colors[15 * 4] === Math.fround(0.8) && cards.colors[21 * 4 + 2] === Math.fround(0.8),
    'Side card colors missing',
  );
  await a.selectScene('mirrors');
  await render({
    causticMode: 'unified-photons',
    photonGather: 'cached',
    photonBudget: 512,
    samples: 1,
    denoise: false,
    bounces: 3,
    indirectMode: 'paths',
    shadowMode: 'rays',
  });
  await a.selectScene('tendrils-reflective-preview');
  await a.idle();
  let s = a.stats();
  check(
    s.balls === 0 && s.mirrorTriangles === 4 && s.mirrorModelTriangles === s.triangles - 12,
    'Wrong scene material counts',
  );
  check(
    s.causticMode === 'paths' &&
      s.bounces === 8 &&
      s.shadowMode === 'rays' &&
      s.indirectMode === 'paths' &&
      s.photonGather === 'indexed',
    'Scene defaults not reset',
  );
  check(s.planarLighting.planes === 2, 'Reflective mesh mistaken for planar groups');
  check(
    document.querySelector('#bounces').value === '8' &&
      document.querySelector('#shadow-mode').value === 'rays' &&
      document.querySelector('#indirect-mode').value === 'paths',
    'Controls out of sync',
  );
  check(
    document.querySelector('#caustic-mode option[value="unified-photons"]').disabled &&
      document.querySelector('#caustic-mode option[value="unified-photon-only"]').disabled,
    'Dense photon mode enabled',
  );
  check(
    document.querySelector('#shadow-mode option[value="raster-map"]').disabled &&
      document.querySelector('#indirect-mode option[value="surface-probes"]').disabled,
    'Unsupported experiment enabled',
  );
  await render({ samples: 3, seed: 17, denoise: true });
  const image = await a.readRadiance();
  check(
    image.every(Number.isFinite) && image.some((v, i) => i % 4 !== 3 && v > 0),
    'Invalid reflected image',
  );
  const guides = await a.readDenoiseGuides();
  let modelPixels = 0;
  for (let p = 0; p < guides.length; p += 16) {
    const triangle = guides[p + 7] - 1;
    if (triangle >= 0 && triangle < s.mirrorModelTriangles) {
      modelPixels++;
      check(guides[p + 3] === 0, 'Mirror model denoised as diffuse');
      for (let c = 0; c < 3; c++)
        check(Math.abs(guides[p + 12 + c] - 0.95) < 0.00001, 'Mirror reflectance not silver');
    }
  }
  check(modelPixels > 0, 'No reflective model surface reached by GPU');
  for (const patch of [
    { shadowMode: 'occlusion-map' },
    { indirectMode: 'surface-probes' },
    { indirectMode: 'bvh-proxies' },
    { causticMode: 'unified-photons', bounces: 3 },
    { causticMode: 'unified-photon-only', denoise: false },
  ]) {
    const before = a.stats();
    let rejected = false;
    try {
      await a.render(patch);
    } catch {
      rejected = true;
    }
    check(rejected, 'Unsupported reflective mesh mode accepted');
    const after = a.stats();
    check(
      after.revision === before.revision &&
        after.bounces === before.bounces &&
        after.causticMode === before.causticMode,
      'Rejected settings mutated accepted state',
    );
  }
  await render({ bounces: 1, samples: 1, denoise: false });
  check((await a.readRadiance()).every(Number.isFinite), 'Budget1 invalid');
  await render({ bounces: 8 });
  const beforeOrbit = await a.readRadiance();
  a.orbit(0.12, -0.07);
  await a.idle();
  const rotated = await a.readRadiance();
  check(
    rotated.some((v, i) => i % 4 !== 3 && Math.abs(v - beforeOrbit[i]) > 0.0001),
    'Orbit did not change reflection',
  );
  await render({ causticMode: 'planar', planarSamples: 4 });
  const direct = await a.readRadiance();
  const cached = await render({ causticMode: 'planar-cached' });
  const cachedImage = await a.readRadiance();
  let difference = 0;
  for (let i = 0; i < direct.length; i++)
    difference = Math.max(difference, Math.abs(direct[i] - cachedImage[i]));
  check(difference < 0.00002, 'Panel-only per-hit/cached mismatch');
  check(
    cached.planarLighting.planes === 2 && cached.planarLighting.active,
    'Panel solver not available',
  );
  await render({ causticMode: 'unified-paths' });
  check((await a.readRadiance()).every(Number.isFinite), 'Unified stochastic reference invalid');
  s = a.stats();
  await a.selectScene('boxes');
  await render({ causticMode: 'paths', photonGather: 'indexed' });
  check(
    a.stats().mirrorModelTriangles === 0 &&
      !document.querySelector('#shadow-mode option[value="raster-map"]').disabled &&
      !document.querySelector('#indirect-mode option[value="surface-probes"]').disabled,
    'Reflective restrictions leaked to ordinary scene',
  );
  await a.selectScene('tendrils-mixed-preview');
  check(
    !document.querySelector('#caustic-mode option[value="unified-photons"]').disabled,
    'Photon mode did not recover',
  );
  return {
    result: 'PASS',
    modelPixels,
    difference,
    triangles: s.triangles,
    mirrorModelTriangles: s.mirrorModelTriangles,
    panels: s.mirrorTriangles,
  };
}
