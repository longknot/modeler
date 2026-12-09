export async function checkTendrilsBall() {
  const a = window.spike;
  const check = (v, m) => {
    if (!v) throw Error(m);
  };
  const render = async (p) =>
    a.render(p).catch((e) => {
      throw Error(`${e} ${document.querySelector('#error').textContent}`);
    });
  const near = (a, b, label) => {
    let maximum = 0;
    for (let i = 0; i < a.length; i++) {
      const d = Math.abs(a[i] - b[i]);
      maximum = Math.max(maximum, d);
      check(d < 0.00002 + Math.abs(a[i]) * 0.00002, `${label} ${i}: ${a[i]} vs ${b[i]}`);
    }
    return maximum;
  };
  await a.selectScene('tendrils-ball-preview');
  check(
    a.stats().balls === 1 && a.stats().mirrorTriangles === 0,
    'Scene should have one BALL and no planar mirrors',
  );
  await render({
    samples: 8,
    bounces: 8,
    denoise: false,
    indirectMode: 'paths',
    shadowMode: 'rays',
    photonGather: 'fixed',
    causticMode: 'paths',
    photonBudget: 4096,
    photonRadius: 0.1,
    seed: 17,
  });
  const original = await a.readRadiance();
  await render({ causticMode: 'path-only' });
  const path = await a.readRadiance();
  await render({ causticMode: 'photons' });
  const full = await a.readRadiance();
  await render({ causticMode: 'photon-only' });
  const isolated = await a.readRadiance();
  near(
    full.map((v, i) => (i % 4 === 3 ? 0 : v - isolated[i])),
    original.map((v, i) => (i % 4 === 3 ? 0 : v - path[i])),
    'Path class decomposition',
  );
  check(
    isolated.some((v, i) => i % 4 !== 3 && v > 0),
    'Scene has no photon light',
  );
  const differences = [];
  for (const samples of [1, 2, 3, 5, 8]) {
    await render({ samples, causticMode: 'photons', photonGather: 'fixed' });
    const perHit = await a.readRadiance();
    const stats = await render({ photonGather: 'cached' });
    differences.push(near(await a.readRadiance(), perHit, `Cached ${samples}`));
    check(stats.cameraPaths === samples, 'Camera paths multiplied');
  }
  check(a.stats().photonCaustics.gathered.submissions === 6, 'Expected64x8 capture tiles');
  const gathered = await a.readGatheredPhotons();
  check(gathered.every(Number.isFinite), 'Nonfinite receiver irradiance');
  const builds = a.stats().photonCaustics.gathered.builds;
  await render({ samples: 4, bounces: 3, denoise: true });
  check((await a.readRadiance(true)).every(Number.isFinite), 'Invalid denoise');
  check(a.stats().photonCaustics.gathered.builds === builds, 'Budget/denoise rebuilt view');
  await a.setResolution(65);
  await a.idle();
  check(a.stats().photonCaustics.gathered.submissions === 14, 'Odd capture lost tiles');
  await render({ denoise: false, bounces: 8, photonGather: 'fixed' });
  const odd = await a.readRadiance();
  await render({ photonGather: 'cached' });
  near(await a.readRadiance(), odd, 'Odd cached');
  return { result: 'PASS', differences, stats: a.stats() };
}
