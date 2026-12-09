export async function checkPhotonGather() {
  const a = window.spike;
  const check = (v, m) => {
    if (!v) throw Error(m);
  };
  const render = async (p) =>
    a.render(p).catch((e) => {
      throw Error(`${e}\n${document.querySelector('#error').textContent}`);
    });
  const near = (one, two, label) => {
    let maximum = 0;
    one.forEach((v, i) => {
      const d = Math.abs(v - two[i]);
      maximum = Math.max(maximum, d);
      check(d <= 0.00002 + Math.abs(v) * 0.00002, `${label} at${i}: ${v} / ${two[i]}`);
    });
    return maximum;
  };
  await a.selectScene('ball-mirrors');
  await render({
    causticMode: 'photons',
    photonGather: 'reference',
    samples: 8,
    seed: 17,
    bounces: 3,
    denoise: false,
    photonBudget: 16384,
  });
  const flat = await a.readRadiance();
  await render({ photonGather: 'indexed' });
  const indexed = await a.readRadiance();
  const indexDifference = near(flat, indexed, 'flat/indexed');
  const beforeProfile = await a.readRadiance();
  const profiled = await a.profilePhotonGather();
  if (a.stats().timings.supported)
    check(profiled?.gpu !== null, 'Missing supported GPU gather timestamps');
  check(
    (await a.readRadiance()).every((v, i) => Object.is(v, beforeProfile[i])),
    'Gather profiling changed accumulation',
  );
  await render({ photonGather: 'fixed' });
  const fixed = await a.readRadiance();
  const cached = await render({ photonGather: 'cached' });
  const picture = await a.readRadiance();
  const cachedDifference = near(fixed, picture, 'same-pattern cached/direct');
  check(cached.cameraPaths === 8, 'Camera paths multiplied');
  const data = await a.readGatheredPhotons();
  check(data.length === 64 * 48 * 16, 'Wrong gathered view size');
  check(data.every(Number.isFinite) && data.some((v) => v > 0), 'Invalid gathered values');
  for (const count of [1, 2, 3, 5]) {
    await render({ photonGather: 'fixed', causticMode: 'photon-only', samples: count });
    const expected = await a.readRadiance();
    await render({ photonGather: 'cached' });
    near(await a.readRadiance(), expected, `cached prefix ${count}`);
  }
  const builds = cached.photonCaustics.gathered.builds;
  const photons = cached.photonCaustics.builds;
  await render({ causticMode: 'photon-only', samples: 1 });
  const first = await a.readRadiance();
  await render({ samples: 4 });
  const four = await a.readRadiance();
  await render({ samples: 5 });
  const five = await a.readRadiance();
  near(
    five,
    four.map((v, i) => (v * 4 + first[i]) / 5),
    'prefix average',
  );
  const eight = await render({ samples: 8 });
  near(await a.readRadiance(), four, 'four-camera cycle');
  check(eight.photonCaustics.gathered.builds === builds, 'Samples rebuilt gathered view');
  await render({ causticMode: 'paths', bounces: 1 });
  const direct = await a.readRadiance();
  await render({ causticMode: 'photons' });
  near(await a.readRadiance(), direct, 'budget1 same camera');
  await render({ bounces: 8, denoise: true });
  check((await a.readRadiance(true)).every(Number.isFinite), 'Cached denoise invalid');
  const guides = await a.readDenoiseGuides();
  check(guides.every(Number.isFinite), 'Nonfinite silhouette guides');
  await render({ indirectMode: 'one-bounce' });
  check(
    a.stats().photonCaustics.gathered.builds === builds,
    'Budget/denoise/integrator rebuilt view',
  );
  a.orbit(0.1, -0.1);
  await a.idle();
  check(a.stats().photonCaustics.gathered.builds === builds + 1, 'Orbit failed to invalidate view');
  check(a.stats().photonCaustics.builds === photons, 'Orbit rebuilt world photons');
  await a.setResolution(65);
  await a.idle();
  const odd = a.stats();
  check(odd.photonCaustics.gathered.bytes === 65 * 49 * 64, 'Odd cache dimensions');
  check(odd.photonCaustics.builds === photons, 'Resize rebuilt world photons');
  await render({ seed: 18, samples: 4, denoise: false });
  check(
    a.stats().photonCaustics.gathered.builds === odd.photonCaustics.gathered.builds + 1,
    'Photon revision failed to invalidate view',
  );
  const pending = render({ lightRadius: 0.6, photonBudget: 65536 });
  const replacement = render({ lightRadius: 0.5, photonBudget: 2048 });
  await Promise.all([pending, replacement]);
  check(a.stats().available && a.stats().completedSamples === 4, 'Cancelled gather did not settle');
  let invalid = false;
  try {
    await a.render({ photonGather: 'wat' });
  } catch {
    invalid = true;
  }
  check(invalid, 'Invalid gather mode accepted');
  await a.selectScene('boxes');
  check(a.stats().photonGather === 'indexed', 'Gather mode leaked to other scene');
  let stale = false;
  try {
    await a.readGatheredPhotons();
  } catch {
    stale = true;
  }
  check(stale, 'Inactive gathered view readback accepted');
  return {
    result: 'PASS',
    indexDifference,
    cachedDifference,
    profiled,
    view: cached.photonCaustics.gathered,
  };
}

export async function checkGatherDisposal() {
  const a = window.spike;
  await a.selectScene('ball-mirrors');
  await a.render({
    photonGather: 'cached',
    causticMode: 'photons',
    photonBudget: 2048,
    denoise: false,
    samples: 4,
    bounces: 3,
  });
  const before = a.stats().photonCaustics.gathered.builds;
  a.orbit(0.11, 0.01);
  const cancelled = a.idle();
  for (let i = 0; i < 100 && a.stats().photonCaustics.gathered.scratchBytes === 0; i++)
    await Promise.resolve();
  if (a.stats().photonCaustics.gathered.scratchBytes === 0)
    throw Error('Missed active gathered-view capture');
  a.orbit(0.12, 0.01);
  await cancelled;
  if (a.stats().photonCaustics.gathered.builds !== before + 1)
    throw Error('Cancelled view published');
  a.orbit(0.13, 0.01);
  const pending = a.idle();
  for (let i = 0; i < 100 && a.stats().photonCaustics.gathered.scratchBytes === 0; i++)
    await Promise.resolve();
  if (a.stats().photonCaustics.gathered.scratchBytes === 0)
    throw Error('Missed active view for disposal');
  a.dispose();
  let stopped = false;
  try {
    await pending;
  } catch {
    stopped = true;
  }
  if (!stopped || a.stats().available || a.stats().photonCaustics.gathered.scratchBytes !== 0)
    throw Error('Gather disposal failed');
  return { result: 'PASS' };
}
