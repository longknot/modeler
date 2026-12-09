export async function checkUnifiedPhotons() {
  const a = window.spike;
  const rows = [];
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
      check(d <= 0.00003 + Math.abs(a[i]) * 0.00003, `${label} ${i}: ${a[i]} vs ${b[i]}`);
    }
    return maximum;
  };
  await render({
    causticMode: 'paths',
    photonGather: 'indexed',
    samples: 1,
    bounces: 8,
    denoise: false,
    shadowMode: 'rays',
    indirectMode: 'paths',
  });
  for (const scene of ['mirrors', 'tendrils-mixed-preview']) {
    await a.selectScene(scene);
    const s = a.stats();
    check(s.mirrorTriangles === 4, 'Panels lost from scene');
    check(s.balls === (scene === 'mirrors' ? 0 : 1), 'Analytic BALL missing');
    check(
      !document.querySelector('#caustic-mode option[value="unified-photons"]').hidden,
      'Unified mode hidden',
    );
    await render({
      causticMode: 'unified-paths',
      bounces: 8,
      indirectMode: 'paths',
      photonGather: 'fixed',
      samples: 5,
      seed: 17,
      photonBudget: 4096,
      photonRadius: 0.2,
    });
    const reference = await a.readRadiance();
    await render({ causticMode: 'unified-path-only' });
    const path = await a.readRadiance();
    await render({ causticMode: 'unified-photons' });
    const image = await a.readRadiance();
    const built = a.stats();
    check(built.photonCaustics.planarTargets === 4, 'Wrong planar targets');
    check(built.photonCaustics.sphereTargets === s.balls, 'Wrong spherical targets');
    await render({ causticMode: 'unified-photon-only' });
    const isolated = await a.readRadiance();
    const decomposition = near(
      image.map((v, i) => (i % 4 === 3 ? 0 : v - isolated[i])),
      reference.map((v, i) => (i % 4 === 3 ? 0 : v - path[i])),
      'Class decomposition',
    );
    check(
      isolated.some((v, i) => i % 4 !== 3 && v > 0),
      `${scene}: no unified lighting, bounces=${a.stats().bounces}, deposits=${a.stats().photonCaustics.deposits}`,
    );
    await render({ causticMode: 'unified-photons', photonGather: 'reference' });
    const flat = await a.readRadiance();
    await render({ photonGather: 'indexed' });
    const indexed = near(await a.readRadiance(), flat, 'Flat/indexed');
    const differences = [];
    for (const samples of [1, 3, 5]) {
      await render({ photonGather: 'fixed', samples });
      const perHit = await a.readRadiance();
      await render({ photonGather: 'cached' });
      differences.push(near(await a.readRadiance(), perHit, `Cached ${samples}`));
      check(a.stats().cameraPaths === samples, 'Extra camera paths');
    }
    const builds = a.stats().photonCaustics.builds;
    const views = a.stats().photonCaustics.gathered.builds;
    await render({ samples: 3, bounces: 3, denoise: true });
    check((await a.readRadiance(true)).every(Number.isFinite), 'Denoise invalid');
    await render({ indirectMode: 'one-bounce' });
    check(
      a.stats().photonCaustics.builds === builds &&
        a.stats().photonCaustics.gathered.builds === views,
      'Sample/budget/integrator rebuilt caches',
    );
    await render({ denoise: false, bounces: 1, causticMode: 'unified-paths' });
    const direct = await a.readRadiance();
    await render({ causticMode: 'unified-photons' });
    near(await a.readRadiance(), direct, 'Budget1');
    if (scene === 'tendrils-mixed-preview') {
      await render({ bounces: 8, causticMode: 'photons' });
      const sphere = a.stats();
      check(sphere.photonCaustics.targets === 1, 'Sphere-only scope changed');
      await render({ causticMode: 'unified-photons' });
      const all = a.stats();
      check(
        all.photonCaustics.builds === sphere.photonCaustics.builds + 1 &&
          all.photonCaustics.targets === 5,
        'Scope switch reused wrong world cache',
      );
      check(
        all.photonCaustics.gathered.builds === sphere.photonCaustics.gathered.builds + 1,
        'Scope switch reused wrong gathered cache',
      );
      await a.setResolution(65);
      await a.idle();
      check(a.stats().photonCaustics.gathered.submissions === 14, 'Odd view tiles');
      await render({ samples: 1, photonGather: 'fixed' });
      const odd = await a.readRadiance();
      await render({ photonGather: 'cached' });
      near(await a.readRadiance(), odd, 'Odd cached');
      const pending = render({ seed: 34, photonBudget: 16384 });
      const replaced = render({ seed: 35, photonBudget: 2048 });
      await Promise.all([pending, replaced]);
      check(
        a.stats().seed === 35 && a.stats().completedSamples === 1,
        'Cancelled unified cache published',
      );
    }
    rows.push({ scene, decomposition, indexed, differences, cache: a.stats().photonCaustics });
  }
  await a.selectScene('boxes');
  check(
    a.stats().causticMode === 'paths' && a.stats().photonGather === 'indexed',
    'Unified mode leaked to nonmirror scene',
  );
  return { result: 'PASS', rows };
}
