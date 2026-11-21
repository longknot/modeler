export async function checkDiffuseProxies() {
  const api = window.spike;
  const { loopImageHash } = await import('/spikes/webgpu-pathtracer/loop-client.mjs');
  const check = (ok, message) => {
    if (!ok) throw Error(message);
  };
  const base = await api.render({
    shadowMode: 'rays',
    samples: 4,
    bounces: 3,
    seed: 17,
    gpuTiming: false,
  });
  const hash = await loopImageHash(await api.readRadiance());
  check(
    hash === '20760095c3ec41e63809ab1ab7793c11d928c0344cf92097d7c0351f02bb14a7',
    'Default image changed',
  );
  check(document.querySelector('#indirect-mode'), 'Missing indirect control');
  check(
    base.indirectMode === 'paths' && base.diffuseProxies.summaryBytes === 0,
    'Default eagerly built proxies',
  );
  const reference = await api.render({ indirectMode: 'one-bounce' });
  check((await api.readRadiance()).every(Number.isFinite), 'Invalid one-bounce reference');
  const approximate = await api.render({
    indirectMode: 'bvh-proxies',
    proxyAngle: 0.2,
    proxySamples: 4,
  });
  const image = await api.readRadiance();
  check(image.every(Number.isFinite), 'Invalid proxy image');
  check(approximate.diffuseProxies.summaryBytes > 0, 'Missing summaries');
  await api.render({ batching: false });
  check(
    (await loopImageHash(await api.readRadiance())) === (await loopImageHash(image)),
    'Proxy batching changed image',
  );
  const angle = await api.render({ proxyAngle: 0.1, batching: true });
  check(angle.diffuseProxies.reused, 'Proxy angle rebuilt lighting');
  for (const patch of [
    { lightRadius: 0.6 },
    { seed: 18 },
    { shadows: false },
    { shadowTraversal: 'closest-hit' },
  ]) {
    const changedLight = await api.render(patch);
    check(!changedLight.diffuseProxies.reused, 'Lighting change reused stale cache');
  }
  await api.render({ lightRadius: 0.5, seed: 17, shadows: true, shadowTraversal: 'any-hit' });
  const repeated = await api.render({ samples: 8 });
  check(repeated.diffuseProxies.reused, 'Diffuse samples rebuilt lighting');
  api.orbit(0.02, 0.01);
  await api.idle();
  check(api.stats().diffuseProxies.reused, 'Orbit rebuilt lighting');
  api.reset();
  await api.idle();
  const changed = await api.render({ proxySamples: 1 });
  check(!changed.diffuseProxies.reused, 'Lighting budget failed to invalidate cache');
  const before = api.stats();
  for (const patch of [
    { indirectMode: 'bad' },
    { proxyAngle: 0 },
    { proxySamples: 2 },
    { traversal: 'brute-force' },
  ]) {
    let failed = false;
    try {
      await api.render(patch);
    } catch {
      failed = true;
    }
    check(failed && api.stats().revision === before.revision, 'Invalid setting mutated renderer');
  }
  for (const shadowMode of ['occlusion-map', 'raster-map']) {
    const stats = await api.render({ shadowMode, samples: 1, cameraSamples: 1, shadowSamples: 1 });
    check((await api.readRadiance()).every(Number.isFinite), 'Invalid cached-primary proxy render');
    check(
      stats.uploads === base.uploads && stats.bvhBuilds === base.bvhBuilds,
      'Indirect mode rebuilt geometry',
    );
  }
  await api.selectScene('mirrors');
  await api.idle();
  check((await api.readRadiance()).every(Number.isFinite), 'Invalid mirrored proxy scene');
  const pending = api.render({ samples: 512 });
  await api.render({ indirectMode: 'paths', samples: 1 });
  await pending;
  api.dispose();
  return {
    result: 'PASS',
    hash,
    reference: reference.timings.compute,
    approximate: approximate.diffuseProxies,
  };
}

export async function checkDiffuseProxyCold() {
  const api = window.spike;
  const compiling = api.render({ indirectMode: 'bvh-proxies', samples: 64 });
  const reference = api.render({ indirectMode: 'paths', samples: 1 });
  await Promise.all([compiling, reference]);
  if (api.stats().completedSamples !== 1 || api.stats().indirectMode !== 'paths')
    throw Error('Cold indirect replacement failed');
  const pending = api.render({ indirectMode: 'bvh-proxies', proxyAngle: 0.4, samples: 64 });
  api.dispose();
  let stopped = false;
  try {
    await pending;
  } catch {
    stopped = true;
  }
  if (!stopped || api.stats().available) throw Error('Cold indirect disposal failed');
  return { result: 'PASS' };
}
