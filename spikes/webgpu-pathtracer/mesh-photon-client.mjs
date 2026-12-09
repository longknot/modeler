export async function checkMeshPhotons() {
  const a = window.spike;
  const check = (v, m) => {
    if (!v) throw Error(m);
  };
  const render = async (p) =>
    a.render(p).catch((e) => {
      throw Error(`${e} ${document.querySelector('#error').textContent}`);
    });
  const near = (one, two, label) => {
    let maximum = 0;
    for (let i = 0; i < one.length; i++) {
      const d = Math.abs(one[i] - two[i]);
      maximum = Math.max(maximum, d);
      check(d <= 0.00003 + Math.abs(one[i]) * 0.00003, `${label}${i}: ${one[i]} vs${two[i]}`);
    }
    return maximum;
  };
  await a.selectScene('tendrils-reflective-preview');
  check(
    !document.querySelector('#caustic-mode option[value="mesh-photons"]').disabled,
    'Mesh photon option disabled',
  );
  check(
    document.querySelector('#caustic-mode option[value="unified-photons"]').disabled,
    'Old target cap removed',
  );
  await render({
    causticMode: 'mesh-paths',
    photonGather: 'fixed',
    samples: 3,
    bounces: 8,
    denoise: false,
    seed: 17,
    photonBudget: 2048,
    photonRadius: 0.2,
  });
  const original = await a.readRadiance();
  await render({ causticMode: 'mesh-path-only' });
  const path = await a.readRadiance();
  const built = await render({ causticMode: 'mesh-photons', photonGather: 'fixed' });
  const image = await a.readRadiance();
  check(
    built.photonCaustics.targets > 256 &&
      built.photonCaustics.targets <= built.mirrorModelTriangles + 4,
    'Full reflective mesh not targeted',
  );
  check(
    built.photonCaustics.targetBytes === built.photonCaustics.targets * 16,
    'Wrong target table size',
  );
  check(
    built.photonCaustics.depthDeposits.slice(1).some((v) => v > 0),
    'No multi-reflection deposits',
  );
  await render({ causticMode: 'mesh-photon-only' });
  const isolated = await a.readRadiance();
  const decomposition = near(
    image.map((v, i) => (i % 4 === 3 ? 0 : v - isolated[i])),
    original.map((v, i) => (i % 4 === 3 ? 0 : v - path[i])),
    'Class decomposition',
  );
  check(
    isolated.some((v, i) => i % 4 !== 3 && v > 0),
    'No mesh cache light',
  );
  await render({ causticMode: 'mesh-photons', photonGather: 'reference' });
  const flat = await a.readRadiance();
  await render({ photonGather: 'indexed' });
  const indexedDifference = near(await a.readRadiance(), flat, 'Flat/indexed');
  check(a.stats().photonCaustics.targetReused, 'Index format rebuilt target distribution');
  const differences = [];
  for (const bounces of [3, 8]) {
    await render({ photonGather: 'fixed', bounces });
    const perHit = await a.readRadiance();
    await render({ photonGather: 'cached' });
    differences.push(near(await a.readRadiance(), perHit, `Cached B${bounces}`));
  }
  const stats = a.stats();
  const world = stats.photonCaustics.builds;
  const views = stats.photonCaustics.gathered.builds;
  await render({ bounces: 3 });
  check(
    a.stats().photonCaustics.builds === world &&
      a.stats().photonCaustics.gathered.builds === views + 1,
    'Budget must invalidate view only',
  );
  const again = a.stats().photonCaustics.gathered.builds;
  await render({ samples: 5, denoise: true, indirectMode: 'one-bounce' });
  check((await a.readRadiance(true)).every(Number.isFinite), 'Mesh denoise invalid');
  check(
    a.stats().photonCaustics.gathered.builds === again,
    'Samples/denoise/integrator rebuilt view',
  );
  await render({ bounces: 1, denoise: false });
  const gathered = await a.readGatheredPhotons();
  check(
    gathered.every((v, i) => i % 4 === 3 || v === 0),
    'Budget1 gathered over-budget photons',
  );
  await render({ causticMode: 'mesh-paths' });
  const direct = await a.readRadiance();
  await render({ causticMode: 'mesh-photons' });
  near(await a.readRadiance(), direct, 'Budget1 pixels');
  await a.setResolution(65);
  await render({ bounces: 8, samples: 1 });
  check(a.stats().photonCaustics.gathered.submissions === 14, 'Odd view tiles');
  await render({ photonGather: 'fixed' });
  const odd = await a.readRadiance();
  await render({ photonGather: 'cached' });
  near(await a.readRadiance(), odd, 'Odd perhit/cache');
  const before = a.stats().photonCaustics.builds;
  a.orbit(0.1, -0.06);
  await a.idle();
  check(a.stats().photonCaustics.builds === before, 'Camera rebuilt world photons');
  const pending = render({ seed: 31, photonBudget: 16384 });
  const replacement = render({ seed: 32, photonBudget: 512 });
  await Promise.all([pending, replacement]);
  check(a.stats().seed === 32 && a.stats().completedSamples === 1, 'Cancelled mesh bake published');
  await a.selectScene('boxes');
  check(a.stats().causticMode === 'paths', 'Mesh mode leaked to nonmirror scene');
  return {
    result: 'PASS',
    decomposition,
    indexedDifference,
    differences,
    cache: built.photonCaustics,
  };
}

export async function checkMeshPhotonDisposal() {
  const a = window.spike;
  await a.selectScene('tendrils-reflective-preview');
  await a.setResolution(64);
  await a.render({
    causticMode: 'mesh-photons',
    photonGather: 'cached',
    photonBudget: 512,
    samples: 1,
    denoise: false,
    bounces: 8,
    seed: 40,
  });
  const builds = a.stats().photonCaustics.builds;
  const active = async () => {
    for (let i = 0; i < 1000 && a.stats().photonCaustics.scratchBytes === 0; i++)
      await new Promise((r) => setTimeout(r, 0));
    if (!a.stats().photonCaustics.scratchBytes) throw Error('Missed active mesh photon bake');
  };
  const pending = a.render({ photonBudget: 65536, seed: 41 });
  await active();
  await Promise.all([pending, a.render({ photonBudget: 512, seed: 42 })]);
  if (a.stats().photonCaustics.builds !== builds + 1 || a.stats().seed !== 42)
    throw Error('Cancelled active mesh bake published');
  const stopped = a.render({ photonBudget: 65536, seed: 43 });
  await active();
  a.dispose();
  let rejected = false;
  try {
    await stopped;
  } catch {
    rejected = true;
  }
  if (
    !rejected ||
    a.stats().available ||
    a.stats().photonCaustics.scratchBytes !== 0 ||
    a.stats().photonCaustics.gathered.scratchBytes !== 0
  )
    throw Error('Disposed mesh bake leaked/published');
  return { result: 'PASS' };
}
