import { loopImageHash } from './loop-client.mjs';
const check = (ok, message) => {
  if (!ok) throw Error(message);
};
export async function checkMaterialNormalMaps() {
  const a = window.spike;
  check(a.stats().normalMapLighting === 'material', 'Material mode is not the default');
  await a.render({
    indirectMode: 'one-bounce',
    causticMode: 'paths',
    photonGather: 'reference',
    samples: 4,
    bounces: 3,
    seed: 17,
    shadowMode: 'rays',
  });
  const reference = await loopImageHash(await a.readRadiance());
  const first = await a.render({
    indirectMode: 'normal-maps',
    normalMapLighting: 'material',
    normalMapStorage: 'dense',
    normalMapExtent: 1.6,
    normalMapSize: 4,
  });
  check(
    first.normalMaps.lighting === 'material' &&
      !first.normalMaps.reused &&
      first.normalMaps.clusters > 0,
    'No material summary',
  );
  check(
    first.normalMaps.sourceDispatches === 0 &&
      first.normalMaps.reduceDispatches === 0 &&
      first.normalMaps.dataReadbacks === 0,
    'Material preparation evaluated/read back lighting',
  );
  check(
    first.normalMaps.canonicalExtraCpuBytes === 0 &&
      first.normalMaps.retainedCpuBytes === first.normalMaps.denseBytes,
    'Material preparation retains bake scratch',
  );
  check((await a.readRadiance()).every(Number.isFinite), 'Invalid material image');
  check(
    (await loopImageHash(await a.readRadiance())) !== reference,
    'Material summary was never used',
  );
  const more = await a.render({ samples: 64 });
  const image = await loopImageHash(await a.readRadiance());
  check(
    more.completedSamples === 64 && more.normalMaps.reused,
    'Render sample budget ignored or rebuilt summary',
  );
  await a.render({ batching: false });
  check(
    (await loopImageHash(await a.readRadiance())) === image,
    'Material render batching changed samples',
  );
  const seeded = await a.render({ seed: 18, batching: true });
  check(
    seeded.normalMaps.reused && (await loopImageHash(await a.readRadiance())) !== image,
    'Seed is stale or rebuilt summary',
  );
  for (const patch of [
    { lightRadius: 0.7 },
    { shadows: false },
    { shadowTraversal: 'closest-hit' },
    { normalMapAngle: 0.4 },
  ]) {
    const changed = await a.render(patch);
    check(
      changed.normalMaps.reused && changed.normalMaps.dataReadbacks === 0,
      'Lighting/query edit rebuilt material summary',
    );
  }
  const beforeBudget = await loopImageHash(await a.readRadiance());
  await a.render({ normalMapSamples: 16 });
  check(
    a.stats().normalMaps.reused && (await loopImageHash(await a.readRadiance())) === beforeBudget,
    'Baked light budget affects runtime material sampling',
  );
  check(
    document.querySelector('#normal-map-samples').disabled,
    'Baked sample budget enabled for material mode',
  );
  const state = a.stats();
  let rejected = false;
  try {
    await a.render({ normalMapLighting: 'bad' });
  } catch {
    rejected = true;
  }
  check(rejected && a.stats().revision === state.revision, 'Invalid lighting mode was not atomic');
  const select = document.querySelector('#normal-map-lighting');
  select.value = 'baked';
  select.dispatchEvent(new Event('change'));
  await a.idle();
  check(
    a.stats().normalMaps.lighting === 'baked' &&
      a.stats().normalMaps.sourceDispatches > 0 &&
      !document.querySelector('#normal-map-samples').disabled,
    'Baked comparison not available',
  );
  const reads = a.stats().normalMaps.dataReadbacks;
  select.value = 'material';
  select.dispatchEvent(new Event('change'));
  await a.idle();
  check(
    a.stats().normalMaps.lighting === 'material' &&
      a.stats().normalMaps.sourceDispatches === 0 &&
      a.stats().normalMaps.dataReadbacks === reads,
    'Material switch rebakes lighting',
  );
  await a.render({
    normalMapStorage: 'rgb8',
    normalMapAngle: 0.8,
    denoise: true,
    shadows: true,
    shadowMode: 'raster-map',
    cameraSamples: 4,
    shadowSamples: 1,
    samples: 4,
  });
  check(
    a.stats().normalMaps.reused && (await a.readRadiance(true)).every(Number.isFinite),
    'Runtime material/denoise/cached-primary integration',
  );
  const grid = await a.render({ normalMapSize: 8 });
  check(
    !grid.normalMaps.reused && grid.normalMaps.sourceDispatches === 0,
    'Material grid invalidation',
  );
  a.orbit(0.02, 0.01);
  await a.idle();
  check(a.stats().normalMaps.reused, 'Camera rebuilt material summary');
  a.reset();
  await a.idle();
  await a.setResolution(65);
  check(a.stats().normalMaps.reused, 'Resolution rebuilt material summary');
  await a.setResolution(64);
  await a.selectScene('mirrors');
  await a.render({
    indirectMode: 'one-bounce',
    shadowMode: 'rays',
    photonGather: 'reference',
    bounces: 1,
    samples: 4,
    denoise: false,
  });
  const direct = await loopImageHash(await a.readRadiance());
  await a.render({ indirectMode: 'normal-maps', normalMapLighting: 'material' });
  check(
    (await loopImageHash(await a.readRadiance())) === direct,
    'Direct-only/mirror primary paths changed',
  );
  const write = GPUQueue.prototype.writeBuffer;
  let intercepted = false;
  GPUQueue.prototype.writeBuffer = function (...args) {
    const result = write.apply(this, args);
    if (!intercepted && a.stats().normalMaps.phase === 'pack') {
      intercepted = true;
      queueMicrotask(() => a.dispose());
    }
    return result;
  };
  let stopped = false;
  try {
    await a.render({ normalMapStorage: 'float' });
  } catch {
    stopped = true;
  } finally {
    GPUQueue.prototype.writeBuffer = write;
  }
  check(
    intercepted &&
      stopped &&
      !a.stats().normalMaps.scratchBytes &&
      !a.stats().normalMaps.persistentBytes,
    'Material upload cancellation leaked resources',
  );
  return { result: 'PASS', first: first.normalMaps, samples: more.completedSamples };
}
