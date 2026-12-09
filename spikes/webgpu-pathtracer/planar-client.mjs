export async function checkPlanar() {
  const a = window.spike;
  const check = (v, m) => {
    if (!v) throw Error(m);
  };
  const render = async (patch) =>
    a.render(patch).catch((e) => {
      throw Error(`${e}\n${document.querySelector('#error').textContent}`);
    });
  const near = (one, two, label) => {
    let maximum = 0;
    one.forEach((v, i) => {
      const d = Math.abs(v - two[i]);
      maximum = Math.max(maximum, d);
      check(d < 0.00002 + Math.abs(v) * 0.00002, `${label} ${i}: ${v} vs ${two[i]}`);
    });
    return maximum;
  };
  await a.selectScene('mirrors');
  await a.setResolution(64);
  const beforeDirect = a.stats().planarLighting.builds;
  await render({
    causticMode: 'planar-cached',
    samples: 1,
    bounces: 1,
    denoise: false,
    shadowMode: 'rays',
    indirectMode: 'paths',
    planarSamples: 4,
  });
  check(
    a.stats().planarLighting.builds === beforeDirect,
    'Budget1 performed expensive cache capture',
  );
  let inactive = false;
  try {
    await a.readPlanarLighting();
  } catch {
    inactive = true;
  }
  check(inactive, 'Budget1 exposed inactive cache');

  await render({
    causticMode: 'planar-paths',
    samples: 8,
    bounces: 8,
    planarSamples: 4,
    seed: 17,
    denoise: false,
    shadowMode: 'rays',
    indirectMode: 'paths',
    gpuTiming: false,
  });
  const reference = await a.readRadiance();
  await render({ causticMode: 'planar-reference-only' });
  const stochastic = await a.readRadiance();
  await render({ causticMode: 'planar', samples: 8 });
  const virtual = await a.readRadiance();
  const cached = await render({ causticMode: 'planar-cached' });
  const image = await a.readRadiance();
  const difference = near(virtual, image, 'per-hit/cached');
  await render({ causticMode: 'planar-cached-only' });
  const isolated = await a.readRadiance();
  check(
    isolated.some((v, i) => i % 4 !== 3 && v > 0),
    'No reflected light',
  );
  near(
    image.map((v, i) => v - isolated[i]),
    reference.map((v, i) => v - stochastic[i]),
    'class substitution',
  );
  for (const count of [1, 2, 3, 5]) {
    await render({ causticMode: 'planar-only', samples: count });
    const expected = await a.readRadiance();
    await render({ causticMode: 'planar-cached-only' });
    near(await a.readRadiance(), expected, `prefix ${count}`);
  }
  const builds = a.stats().planarLighting.builds;
  await render({ causticMode: 'planar-paths', bounces: 1 });
  const direct = await a.readRadiance();
  await render({ causticMode: 'planar-cached' });
  near(await a.readRadiance(), direct, 'budget1');
  await render({ bounces: 8, samples: 4, denoise: true });
  check((await a.readRadiance(true)).every(Number.isFinite), 'Planar denoise invalid');
  await render({ indirectMode: 'one-bounce' });
  check(
    a.stats().planarLighting.builds === builds,
    'Samples/bounces/denoise/integrator rebuilt cache',
  );
  a.orbit(0.1, -0.1);
  await a.idle();
  check(a.stats().planarLighting.builds === builds + 1, 'Camera failed invalidation');
  await a.setResolution(65);
  await a.idle();
  check(a.stats().planarLighting.bytes === 65 * 49 * 64, 'Odd cache size');
  check(a.stats().planarLighting.submissions === 14, 'Odd cache tile coverage');
  const old = a.stats().planarLighting.builds;
  await render({ planarSamples: 16, denoise: false });
  check(a.stats().planarLighting.builds === old + 1, 'Budget did not invalidate');
  const light = a.stats().planarLighting.builds;
  await render({ lightRadius: 0.6 });
  check(a.stats().planarLighting.builds === light + 1, 'Light did not invalidate');
  await render({ lightRadius: 0.5 });
  await render({ causticMode: 'planar', planarSamples: 4 });
  const accepted = a.stats();
  let rejected = false;
  try {
    await a.setResolution(256);
  } catch {
    rejected = true;
  }
  check(
    rejected && a.stats().width === accepted.width && a.stats().causticMode === 'planar',
    'Resize limit not atomic',
  );
  for (const patch of [
    { planarSamples: 64 },
    { planarSamples: 5 },
    { shadowMode: 'raster-map' },
    { indirectMode: 'surface-probes' },
  ]) {
    let bad = false;
    try {
      await a.render(patch);
    } catch {
      bad = true;
    }
    check(bad, 'Invalid planar settings accepted');
  }
  check(
    document.querySelector('#resolution option[value="256"]').disabled,
    'Large per-hit resolution enabled',
  );
  check(
    document.querySelector('#planar-samples option[value="64"]').disabled,
    'Per-hit64 strata enabled',
  );
  await render({ causticMode: 'planar-cached' });
  await a.setResolution(256);
  await a.idle();
  check(
    document.querySelector('#caustic-mode option[value="planar"]').disabled,
    'Large direct mode enabled',
  );
  let invalid = false;
  try {
    await a.render({ causticMode: 'planar' });
  } catch {
    invalid = true;
  }
  check(invalid && a.stats().causticMode === 'planar-cached', 'Per-hit size configure not atomic');
  await a.setResolution(64);
  await a.selectScene('tendrils-mirrors-preview');
  check(a.stats().causticMode === 'paths', 'Planar mode leaked across scenes');
  const preview = await render({
    causticMode: 'planar-cached',
    samples: 2,
    bounces: 8,
    planarSamples: 4,
  });
  check((await a.readRadiance()).every(Number.isFinite), 'Preview tendrils invalid');
  return {
    result: 'PASS',
    difference,
    cache: cached.planarLighting,
    preview: { triangles: preview.triangles, preparation: preview.planarLighting },
  };
}
export async function checkPlanarDisposal() {
  const a = window.spike;
  await a.selectScene('mirrors');
  await a.setResolution(65);
  await a.render({
    causticMode: 'planar-cached',
    samples: 2,
    bounces: 8,
    denoise: false,
    planarSamples: 4,
  });
  const before = a.stats().planarLighting.builds;
  a.orbit(0.1, 0.01);
  const cancelled = a.idle();
  for (let i = 0; i < 100 && a.stats().planarLighting.scratchBytes === 0; i++)
    await Promise.resolve();
  if (a.stats().planarLighting.scratchBytes === 0) throw Error('Missed active planar tile');
  a.orbit(0.1, 0.01);
  await cancelled;
  if (a.stats().planarLighting.builds !== before + 1)
    throw Error('Cancelled planar view published');
  a.orbit(0.1, 0.01);
  const pending = a.idle();
  for (let i = 0; i < 100 && a.stats().planarLighting.scratchBytes === 0; i++)
    await Promise.resolve();
  if (a.stats().planarLighting.scratchBytes === 0) throw Error('Missed planar disposal tile');
  a.dispose();
  let stopped = false;
  try {
    await pending;
  } catch {
    stopped = true;
  }
  if (!stopped || a.stats().available || a.stats().planarLighting.scratchBytes !== 0)
    throw Error('Planar disposal leaked');
  return { result: 'PASS' };
}
