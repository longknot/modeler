import { checkAtlasBatchFaults, checkAtlasCompletionTail } from './atlas-batch-fixtures.js';
// Browser-only assertions shared by portable and native-CDP runners.
import { checkAtlasMaps } from './atlas-fixtures.js';
const check = (value, message) => {
  if (!value) throw Error(message);
};
const same = (a, b, message) => check(JSON.stringify(a) === JSON.stringify(b), message);
const samePixels = (a, b) =>
  check(
    a.length === b.length && a.every((v, i) => Object.is(v, b[i])),
    'Hardware rebuild changed image',
  );
export async function checkAtlasHardwareClient() {
  const api = window.spike;
  await api.idle();
  const initial = await api.render({
    shadowMode: 'atlas-map',
    atlasClipping: 'hardware',
    atlasCompaction: false,
    mapBatching: true,
    samples: 1,
    bounces: 1,
    cameraSamples: 1,
    shadowSamples: 1,
  });
  check(initial.atlasHardwareClipping, 'No clip-distances on device');
  check(
    initial.mapPreparation.atlas.outputBytes === 4096 * 64 * 8,
    'Hardware output is not 8-byte pairs',
  );
  check(initial.atlasScratchBytes < 8 * 1024 * 1024, 'Fresh hardware selected fan workspace');
  const image = await api.readRadiance();
  check(image.every(Number.isFinite), 'Nonfinite hardware image');
  const fixtures = [];
  for (const size of [4, 6, 8])
    for (const quota of [16, 64])
      fixtures.push(...(await checkAtlasMaps(size, quota, true, false, 'hardware')));
  check(fixtures.length === 192, 'Missing coverage rows');
  for (const row of fixtures)
    check(row.atlas.triangles === row.atlas.candidates, 'Pair/input count differs');
  const safety = {
    faults: await checkAtlasBatchFaults('hardware'),
    tails: await checkAtlasCompletionTail('hardware'),
  };
  check(
    safety.faults.length === 2 && safety.tails.length === 2,
    'Missing early-error/tail witnesses',
  );
  for (const mapBatching of [false, true])
    for (const atlasCompaction of [false, true]) {
      await api.render({ mapBatching, atlasCompaction });
      samePixels(await api.readRadiance(), image);
    }
  const valid = api.stats();
  for (const atlasClipping of ['bad', null, 1]) {
    let message = '';
    try {
      await api.render({ atlasClipping });
    } catch (e) {
      message = String(e);
    }
    check(message.includes('Atlas clipping'), 'Invalid clipping accepted');
    same(api.stats(), valid, 'Invalid clipping mutated state');
  }
  const select = document.querySelector('#atlas-clipping');
  select.value = 'compute';
  select.dispatchEvent(new Event('change'));
  await api.idle();
  const fan = await api.readRadiance();
  check(api.stats().atlasClipping === 'compute', 'Compute selector failed');
  check(api.stats().uploads === initial.uploads, 'Strategy switch uploaded geometry');
  select.value = 'hardware';
  select.dispatchEvent(new Event('change'));
  await api.idle();
  samePixels(await api.readRadiance(), image);
  check(api.stats().atlasScratchBytes > 84 * 1024 * 1024, 'Resident fan workspace not reported');
  check(
    api.stats().atlasActiveScratchBytes < 8 * 1024 * 1024,
    'Active hardware workspace is not small',
  );
  const multi = await api.render({ cameraSamples: 4, shadowSamples: 2, atlasCompaction: false });
  const multiPixels = await api.readRadiance();
  const maps = [];
  for (let camera = 0; camera < 4; camera++)
    maps.push((await api.readOcclusionMap(32, 24, camera)).bits);
  await api.render({ mapBatching: false, atlasCompaction: true, gpuTiming: false });
  samePixels(await api.readRadiance(), multiPixels);
  for (let camera = 0; camera < 4; camera++)
    same((await api.readOcclusionMap(32, 24, camera)).bits, maps[camera], 'Camera mask changed');
  const before = api.stats();
  const reuse = await api.render({ samples: 4, bounces: 3 });
  check(
    reuse.mapPreparation.reused && reuse.mapDispatches === before.mapDispatches,
    'Diffuse rebuilt maps',
  );
  await api.setResolution(129);
  await api.idle();
  await api.setResolution(64);
  await api.idle();
  await api.render({ samples: 1, bounces: 1 });
  samePixels(await api.readRadiance(), multiPixels);
  await api.render({ atlasCandidates: 16, atlasCompaction: false, mapBatching: true });
  await api.selectScene('tendrils-preview');
  await api.idle();
  const previewStatic = api.stats();
  const previewPixels = await api.readRadiance();
  check(previewPixels.every(Number.isFinite), 'Nonfinite preview');
  const previewMaps = [];
  for (let camera = 0; camera < 4; camera++)
    previewMaps.push((await api.readOcclusionMap(32, 24, camera)).bits);
  const previewCompact = await api.render({ atlasCompaction: true });
  samePixels(await api.readRadiance(), previewPixels);
  for (let camera = 0; camera < 4; camera++)
    same(
      (await api.readOcclusionMap(32, 24, camera)).bits,
      previewMaps[camera],
      'Compacted preview tile changed',
    );
  for (const key of ['candidates', 'triangles'])
    check(
      previewCompact.mapPreparation.atlas[key] === previewStatic.mapPreparation.atlas[key],
      'Compacted preview changed work',
    );
  check(
    previewCompact.mapPreparation.atlas.scheduledHits <
      previewStatic.mapPreparation.atlas.scheduledHits,
    'Nonidentity compacted pair emission not exercised',
  );
  const prior = api.stats();
  const old = api.render({ shadowSamples: 16 });
  const deadline = Date.now() + 30000;
  while (api.stats().mapDispatches === prior.mapDispatches) {
    check(Date.now() < deadline, 'No clipping work to cancel');
    await new Promise((r) => setTimeout(r, 2));
  }
  await Promise.all([old, api.render({ atlasClipping: 'compute', shadowSamples: 1 })]);
  check(api.stats().atlasClipping === 'compute', 'Clipping cancellation failed');
  const pending = api.render({ atlasClipping: 'hardware', shadowSamples: 16 });
  api.dispose();
  let stopped = false;
  try {
    await pending;
  } catch {
    stopped = true;
  }
  check(stopped, 'In-flight hardware disposal did not stop');
  let sum = 0;
  let max = 0;
  for (let i = 0; i < image.length; i++) {
    const d = Math.abs(image[i] - fan[i]);
    sum += d * d;
    max = Math.max(max, d);
  }
  return {
    initial,
    fixtures,
    safety,
    multi,
    stopped,
    previewStatic,
    previewCompact,
    fanDifference: { rmse: Math.sqrt(sum / image.length), max },
  };
}
export async function checkAtlasClipUnavailable() {
  const api = window.spike;
  await api.idle();
  const before = api.stats();
  let message = '';
  try {
    await api.render({ atlasClipping: 'hardware' });
  } catch (e) {
    message = String(e);
  }
  check(message.includes('clip-distances'), 'Unsupported hardware accepted');
  same(api.stats(), before, 'Unsupported strategy mutated state');
  check(
    document.querySelector('#atlas-clipping option[value="hardware"]').disabled,
    'Unsupported choice enabled',
  );
  api.dispose();
  return { before, message };
}
export async function checkAtlasClipCold() {
  const api = window.spike;
  await api.idle();
  const stats = await api.render({
    shadowMode: 'atlas-map',
    atlasClipping: 'hardware',
    samples: 1,
  });
  const finite = (await api.readRadiance()).every(Number.isFinite);
  check(finite, 'Nonfinite no-timestamp output');
  check(!stats.timings.supported, 'No-timestamp feature override ignored');
  const pending = api.render({ mapSize: 4 });
  api.dispose();
  let stopped = false;
  try {
    await pending;
  } catch {
    stopped = true;
  }
  check(stopped, 'Cold pipeline disposal failed');
  return { stats, finite, stopped };
}
