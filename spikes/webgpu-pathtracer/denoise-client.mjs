export async function checkDenoise() {
  const api = window.spike;
  const { loopImageHash: hash } = await import('/spikes/webgpu-pathtracer/loop-client.mjs');
  const check = (ok, message) => {
    if (!ok) throw Error(message);
  };
  const baseline = await api.render({
    denoise: false,
    samples: 4,
    bounces: 3,
    seed: 17,
    shadowMode: 'rays',
    indirectMode: 'paths',
    gpuTiming: false,
  });
  const raw = await api.readRadiance();
  check(
    (await hash(raw)) === '20760095c3ec41e63809ab1ab7793c11d928c0344cf92097d7c0351f02bb14a7',
    'Default raw fingerprint changed',
  );
  check(baseline.denoising.bytes === 0, 'Default eagerly allocated denoise buffers');
  let rejected = false;
  try {
    await api.readRadiance(true);
  } catch {
    rejected = true;
  }
  check(rejected, 'Disabled filtered readback accepted');
  const enabled = await api.render({ denoise: true });
  check(
    (await hash(await api.readRadiance())) === (await hash(raw)),
    'Denoising changed raw transport',
  );
  const filtered = await api.readRadiance(true);
  const guides = await api.readDenoiseGuides();
  check(filtered.every(Number.isFinite), 'Nonfinite filtered result');
  check(
    enabled.denoising.bytes === enabled.width * enabled.height * 80,
    'Unexpected denoise memory',
  );
  check(
    enabled.denoising.dispatches === enabled.presentations,
    'Filtered per sample rather than per preview',
  );
  let eligible = 0;
  let changed = 0;
  for (let p = 0; p < filtered.length / 4; p++) {
    if (guides[p * 16 + 3] === 0) {
      for (let c = 0; c < 3; c++)
        check(filtered[p * 4 + c] === raw[p * 4 + c], 'Rejected pixel changed');
    } else eligible++;
    if (filtered[p * 4] !== raw[p * 4]) changed++;
  }
  check(eligible > 0 && changed > 0, 'No active denoising');
  const filteredHash = await hash(filtered);
  await api.render({ batching: false });
  check((await hash(await api.readRadiance(true))) === filteredHash, 'Batching changed denoising');
  const before = api.stats();
  rejected = false;
  try {
    await api.render({ denoise: 'on' });
  } catch {
    rejected = true;
  }
  check(
    rejected && api.stats().revision === before.revision,
    'Invalid denoise setting mutated renderer',
  );
  await api.render({ bounces: 1 });
  check(
    (await hash(await api.readRadiance())) === (await hash(await api.readRadiance(true))),
    'Direct-only image changed',
  );
  for (const indirectMode of ['paths', 'one-bounce', 'bvh-proxies']) {
    for (const shadowMode of ['rays', 'raster-map']) {
      await api.render({
        denoise: false,
        indirectMode,
        shadowMode,
        samples: 2,
        bounces: 3,
        cameraSamples: 4,
        shadowSamples: 1,
        batching: true,
      });
      const expected = await hash(await api.readRadiance());
      await api.render({ denoise: true });
      check(
        (await hash(await api.readRadiance())) === expected,
        `Raw changed ${indirectMode}/${shadowMode}`,
      );
      check((await api.readRadiance(true)).every(Number.isFinite), 'Invalid optional mode');
    }
  }
  await api.render({ shadowMode: 'rays', indirectMode: 'paths', samples: 4 });
  await api.selectScene('mirrors');
  await api.idle();
  const mirrorRaw = await api.readRadiance();
  const mirrorFiltered = await api.readRadiance(true);
  const mirrorGuides = await api.readDenoiseGuides();
  let mirrors = 0;
  const mirrorStats = api.stats();
  for (let p = 0; p < mirrorRaw.length / 4; p++) {
    const triangle = mirrorGuides[p * 16 + 7] - 1;
    const isMirror =
      triangle >= mirrorStats.triangles - mirrorStats.mirrorTriangles &&
      triangle < mirrorStats.triangles;
    if (isMirror) {
      check(mirrorGuides[p * 16 + 3] === 0, 'Primary mirror was eligible');
      mirrors++;
      for (let c = 0; c < 3; c++)
        check(mirrorRaw[p * 4 + c] === mirrorFiltered[p * 4 + c], 'Mirror/rejected pixel blurred');
    }
  }
  check(mirrors > 0, 'No mirror bypass witness');
  await api.selectScene('boxes');
  await api.idle();
  await api.render({ samples: 4, seed: 17, bounces: 3 });
  check(
    (await hash(await api.readRadiance(true))) === filteredHash,
    'Scene replacement left stale guides',
  );
  api.orbit(0.02, 0.01);
  await api.idle();
  api.reset();
  await api.idle();
  check(
    (await hash(await api.readRadiance(true))) === filteredHash,
    'Camera reset left stale guides',
  );
  await api.setResolution(65);
  await api.setResolution(64);
  await api.idle();
  check((await hash(await api.readRadiance(true))) === filteredHash, 'Resize left stale guides');
  check(api.stats().uploads > baseline.uploads, 'Scene switch not exercised');
  return {
    eligible,
    changed,
    pixels: filtered.length / 4,
    filteredHash,
    mirrors,
    stats: api.stats().denoising,
  };
}
export async function checkDenoiseCold(dispose = false) {
  const api = window.spike;
  await api.idle();
  const old = api.render({ denoise: true, samples: 1024, bounces: 8 });
  if (dispose) {
    api.dispose();
    try {
      await old;
    } catch {}
    return { disposed: true };
  }
  const current = api.render({ denoise: false, samples: 2, bounces: 1 });
  await Promise.all([old, current]);
  if (!api.stats().available || api.stats().denoise || api.stats().completedSamples !== 2)
    throw Error('Cold replacement published stale denoise');
  return { available: true };
}
