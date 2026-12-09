import { loopImageHash } from './loop-client.mjs';
const check = (ok, message) => {
  if (!ok) throw Error(message);
};
export async function checkNormalMaps() {
  const a = window.spike;
  const original = await a.render({
    indirectMode: 'paths',
    causticMode: 'paths',
    photonGather: 'reference',
    samples: 4,
    bounces: 3,
    seed: 17,
    shadowMode: 'rays',
    gpuTiming: true,
  });
  const originalHash = await loopImageHash(await a.readRadiance());
  check(!original.normalMaps.persistentBytes, 'Default allocated normal maps');
  await a.render({ indirectMode: 'one-bounce' });
  const oneBounceHash = await loopImageHash(await a.readRadiance());
  const first = await a.render({
    indirectMode: 'normal-maps',
    normalMapSize: 4,
    normalMapStorage: 'dense',
    normalMapLighting: 'baked',
    normalMapExtent: 1.6,
    normalMapAngle: 0.8,
    normalMapSamples: 4,
  });
  const firstImage = await a.readRadiance();
  check(firstImage.every(Number.isFinite), 'Nonfinite cached image');
  check(!first.normalMaps.reused && !first.normalMaps.scratchBytes, 'Cold bake/release');
  check(first.normalMaps.clusters > 0, 'No mapped boxes clusters');
  const firstHash = await loopImageHash(firstImage);
  check(firstHash !== oneBounceHash, 'Mapped cache was never used in Boxes');
  for (const storage of ['float', 'rgb8', 'dense']) {
    const converted = await a.render({ normalMapStorage: storage });
    check(
      converted.normalMaps.reused && !converted.normalMaps.storageReused,
      'Format conversion rebaked lighting',
    );
    check(
      converted.normalMaps.dataReadbacks === first.normalMaps.dataReadbacks,
      'Format conversion read back source again',
    );
    const image = await a.readRadiance();
    let error = 0;
    let power = 0;
    for (let i = 0; i < image.length; i++)
      if (i % 4 !== 3) {
        error += (image[i] - firstImage[i]) ** 2;
        power += firstImage[i] ** 2;
      }
    check(
      Math.sqrt(error / Math.max(power, 1e-20)) < (storage === 'rgb8' ? 0.01 : 1e-5),
      'Representation colour error',
    );
  }
  if (!document.querySelector('#gpu-timing').disabled) {
    const profile = await a.profileNormalMaps('random', 32);
    check(
      profile.checksum.every(Number.isFinite) && profile.checksum[3] === 8,
      'Lookup profile output',
    );
  }
  const repeated = await a.render({ samples: 8 });
  check(repeated.normalMaps.reused, 'Image samples rebuilt world lighting');
  const hash = await loopImageHash(await a.readRadiance());
  await a.render({ batching: false });
  check((await loopImageHash(await a.readRadiance())) === hash, 'Transport batching changed image');
  const angled = await a.render({ normalMapAngle: 0.4, batching: true });
  check(angled.normalMaps.reused, 'Query angle rebuilt radiance');
  a.orbit(0.02, 0.01);
  await a.idle();
  check(a.stats().normalMaps.reused, 'Orbit rebuilt lighting');
  a.reset();
  await a.idle();
  await a.setResolution(65);
  check(a.stats().normalMaps.reused, 'Resolution rebuilt lighting');
  await a.setResolution(64);
  for (const patch of [
    { seed: 18 },
    { lightRadius: 0.6 },
    { shadows: false },
    { shadowTraversal: 'closest-hit' },
    { normalMapSamples: 1 },
  ]) {
    const changed = await a.render(patch);
    check(!changed.normalMaps.reused, 'Stale source lighting reused');
  }
  const changedGrid = await a.render({ normalMapSize: 8 });
  check(!changedGrid.normalMaps.reused, 'Grid reused old cache');
  const changedExtent = await a.render({ normalMapExtent: 0.4 });
  check(!changedExtent.normalMaps.reused, 'Extent reused old frontier');
  await a.render({ normalMapExtent: 1.6, denoise: false, normalMapStorage: 'rgb8' });
  const denoised = await a.render({ denoise: true, samples: 4 });
  check(
    denoised.normalMaps.reused &&
      denoised.normalMaps.clusters > 0 &&
      (await a.readRadiance(true)).every(Number.isFinite),
    'Denoise integration',
  );
  for (const shadowMode of ['occlusion-map', 'raster-map']) {
    const cached = await a.render({
      shadowMode,
      shadows: true,
      lightRadius: 0.5,
      cameraSamples: 4,
      shadowSamples: 1,
      samples: 4,
      denoise: false,
    });
    check((await a.readRadiance()).every(Number.isFinite), 'Cached primary shadow integration');
    check(!cached.normalMaps.scratchBytes, 'Shadow integration leaked scratch');
  }
  const storageControl = document.querySelector('#normal-map-storage');
  storageControl.value = 'float';
  storageControl.dispatchEvent(new Event('change'));
  await a.idle();
  check(
    a.stats().normalMapStorage === 'float' &&
      a.stats().normalMaps.storage === 'float' &&
      a.stats().normalMaps.reused,
    'Storage control not connected to format-only conversion',
  );
  const before = a.stats();
  for (const patch of [
    { normalMapStorage: 'bad' },
    { normalMapSize: 16 },
    { normalMapExtent: 0 },
    { normalMapAngle: 1 },
    { normalMapSamples: 2 },
    { causticMode: 'mesh-photons' },
    { photonGather: 'indexed' },
    { traversal: 'brute-force' },
  ]) {
    let failed = false;
    try {
      await a.render(patch);
    } catch {
      failed = true;
    }
    check(failed && a.stats().revision === before.revision, 'Invalid settings were not atomic');
  }
  const control = document.querySelector('#normal-map-size');
  control.value = '4';
  control.dispatchEvent(new Event('change'));
  await a.idle();
  check(a.stats().normalMapSize === 4, 'Grid control not connected');
  await a.render({
    indirectMode: 'paths',
    shadowMode: 'rays',
    denoise: false,
    normalMapAngle: 0.8,
    seed: 17,
    lightRadius: 0.5,
    shadows: true,
    shadowTraversal: 'any-hit',
    samples: 4,
    bounces: 3,
    batching: true,
  });
  check(
    (await loopImageHash(await a.readRadiance())) === originalHash,
    'Default changed after cache use',
  );
  await a.selectScene('mirrors');
  await a.render({ indirectMode: 'one-bounce', photonGather: 'reference', bounces: 1, samples: 4 });
  const direct = await loopImageHash(await a.readRadiance());
  await a.render({ indirectMode: 'normal-maps' });
  check(
    (await loopImageHash(await a.readRadiance())) === direct,
    'Direct/mirror budget-one image changed',
  );
  await a.selectScene('balls');
  const ballState = a.stats();
  let rejected = false;
  try {
    await a.render({ indirectMode: 'normal-maps', photonGather: 'reference' });
  } catch {
    rejected = true;
  }
  check(rejected && a.stats().revision === ballState.revision, 'Native BALL was accepted');
  await a.selectScene('boxes');
  await a.render({
    indirectMode: 'normal-maps',
    photonGather: 'reference',
    normalMapExtent: 1.6,
    normalMapSamples: 4,
    bounces: 3,
    samples: 1,
  });
  console.log('NORMALMAP checking cancellation');
  const submit = GPUQueue.prototype.submit;
  let intercepted = false;
  GPUQueue.prototype.submit = function (commands) {
    const result = submit.call(this, commands);
    if (!intercepted && a.stats().normalMaps.phase === 'source') {
      intercepted = true;
      queueMicrotask(() => a.dispose());
    }
    return result;
  };
  let stopped = false;
  try {
    await a.render({ normalMapSamples: 16 });
  } catch {
    stopped = true;
  } finally {
    GPUQueue.prototype.submit = submit;
  }
  check(intercepted, 'Did not cancel an in-flight source submission');
  check(
    stopped &&
      !a.stats().available &&
      !a.stats().normalMaps.scratchBytes &&
      !a.stats().normalMaps.persistentBytes,
    'Active bake disposal leaked resources',
  );
  return {
    result: 'PASS',
    originalHash,
    firstHash,
    first: first.normalMaps,
    denoised: denoised.normalMaps,
  };
}
