export async function checkPhotons() {
  const a = window.spike;
  const check = (v, m) => {
    if (!v) throw Error(m);
  };
  const render = async (patch) => {
    try {
      return await a.render(patch);
    } catch (e) {
      throw Error(`${e}\n${document.querySelector('#error').textContent}`);
    }
  };
  await a.selectScene('ball-mirrors');
  await render({
    causticMode: 'paths',
    samples: 8,
    bounces: 3,
    seed: 17,
    denoise: false,
    indirectMode: 'paths',
    gpuTiming: false,
  });
  const original = await a.readRadiance();
  await render({ causticMode: 'path-only' });
  const stochastic = await a.readRadiance();
  let built = await render({ causticMode: 'photons', photonBudget: 16384, photonRadius: 0.2 });
  const cached = await a.readRadiance();
  check(built.photonCaustics.deposits > 0, 'No photon deposits');
  await render({ causticMode: 'photon-only' });
  const isolated = await a.readRadiance();
  check(
    isolated.some((v, i) => i % 4 !== 3 && v > 0),
    'No gathered caustics',
  );
  let error = 0;
  for (let i = 0; i < original.length; i++)
    if (i % 4 !== 3) {
      error = Math.max(error, Math.abs(cached[i] - isolated[i] - (original[i] - stochastic[i])));
    }
  check(error < 0.00002, `Path class double counted or unrelated light changed: ${error}`);
  await render({ causticMode: 'photons', seed: 18 });
  built = await render({ seed: 17 });
  check(
    (await a.readRadiance()).every((v, i) => Object.is(v, cached[i])),
    'Repeated photon build changed image',
  );
  const reused = await render({ causticMode: 'photons', samples: 4, bounces: 1 });
  check(
    reused.photonCaustics.builds === built.photonCaustics.builds,
    'Samples/bounces rebuilt cache',
  );
  const direct = await a.readRadiance();
  await render({ causticMode: 'paths' });
  check(
    (await a.readRadiance()).every((v, i) => Object.is(v, direct[i])),
    'Budget1 changed',
  );
  await render({ causticMode: 'photons', samples: 4, bounces: 3, denoise: true });
  check((await a.readRadiance(true)).every(Number.isFinite), 'Photon denoise invalid');
  const one = await render({ indirectMode: 'one-bounce' });
  check(one.photonCaustics.builds === built.photonCaustics.builds, 'Indirect mode rebuilt cache');
  const beforeOrbit = a.stats();
  a.orbit(0.1, -0.1);
  await a.idle();
  check(
    a.stats().photonCaustics.builds === beforeOrbit.photonCaustics.builds,
    'Orbit rebuilt cache',
  );
  await a.setResolution(128);
  await a.idle();
  check(a.stats().photonCaustics.builds === built.photonCaustics.builds, 'Resize rebuilt cache');
  await a.setResolution(64);
  await a.idle();
  const next = await render({ seed: 18, denoise: false });
  check(next.photonCaustics.builds === built.photonCaustics.builds + 1, 'Seed not invalidated');
  const light = await render({ lightRadius: 0.6 });
  check(light.photonCaustics.builds === next.photonCaustics.builds + 1, 'Light not invalidated');
  const radius = await render({ photonRadius: 0.4 });
  check(
    radius.photonCaustics.builds === light.photonCaustics.builds + 1,
    'Gather radius not invalidated',
  );
  for (const patch of [
    { photonBudget: 0 },
    { photonRadius: 0 },
    { causticMode: 'wat' },
    { causticMode: 'photon-only', denoise: true },
  ]) {
    let rejected = false;
    try {
      await a.render(patch);
    } catch {
      rejected = true;
    }
    check(rejected, 'Invalid photon settings accepted');
  }
  const pending = render({ photonBudget: 262144, seed: 21, samples: 2 });
  const replacement = render({ photonBudget: 2048, seed: 22, samples: 2 });
  await Promise.all([pending, replacement]);
  check(
    a.stats().photonBudget === 2048 && a.stats().completedSamples === 2,
    'Cancelled build published',
  );
  const scenes = [];
  for (const [name, count] of [
    ['balls-8', 8],
    ['balls-64', 64],
  ]) {
    await a.selectScene(name);
    const stats = await render({ photonBudget: 2048, samples: 1, denoise: false });
    check(
      stats.balls === count && stats.photonCaustics.targets === count,
      'Wrong shared sphere targets',
    );
    check((await a.readRadiance()).every(Number.isFinite), 'Invalid multi-ball image');
    scenes.push({ scene: name, balls: count, ...stats.photonCaustics });
  }
  await a.selectScene('boxes');
  check(a.stats().causticMode === 'paths', 'Scene leaked photon mode');
  return { result: 'PASS', classDifference: error, scenes, cache: built.photonCaustics };
}

export async function checkPhotonDisposal() {
  const a = window.spike;
  await a.selectScene('ball-mirrors');
  const pending = a.render({
    causticMode: 'photons',
    photonBudget: 262144,
    seed: 44,
    denoise: false,
    samples: 2,
  });
  for (let i = 0; i < 100 && a.stats().photonCaustics.scratchBytes === 0; i++)
    await new Promise((r) => setTimeout(r, 1));
  if (a.stats().photonCaustics.scratchBytes === 0)
    throw Error('Disposal test missed active photon build');
  a.dispose();
  let stopped = false;
  try {
    await pending;
  } catch {
    stopped = true;
  }
  if (!stopped || a.stats().available || a.stats().photonCaustics.scratchBytes !== 0)
    throw Error('Photon disposal leaked or published');
  return { result: 'PASS' };
}
