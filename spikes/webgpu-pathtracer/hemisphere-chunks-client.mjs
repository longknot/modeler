import { GpuTimer } from './timing.ts';
const check = (v, m) => {
  if (!v) throw Error(m);
};
const digest = async (image) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new Float32Array(image).buffer)))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
/** Baseline cold-source reference can also run against the frozen pre-change class. */
export async function coldHemisphereReference(batched = false) {
  const a = window.spike;
  await a.render({ indirectMode: 'paths', causticMode: 'paths', samples: 1, gpuTiming: false });
  await a.selectScene('tendrils-mirrors');
  await a.setResolution(65);
  const rows = [];
  for (const [projection, visibility, size] of [
    ['pyramid', 'raster', 8],
    ['pyramid', 'rays', 8],
    ['pyramid', 'raster', 16],
    ['pyramid', 'rays', 16],
    ['cube', 'raster', 8],
    ['fisheye', 'raster', 8],
    ['fisheye-bounds', 'raster', 8],
  ]) {
    const s = await a.render({
      indirectMode: 'hemisphere-maps',
      hemisphereProjection: projection,
      hemisphereVisibility: visibility,
      hemisphereBatching: batched,
      hemisphereGeometry: 'patches',
      hemisphereOriginalNormals: true,
      hemisphereIsolate: true,
      hemisphereSize: size,
      samples: 4,
      bounces: 8,
      seed: 0,
    });
    rows.push({
      projection,
      visibility,
      size,
      hash: await digest(await a.readRadiance()),
      cache: s.hemispheres,
    });
  }
  return { result: 'PASS', batched, rows };
}
export async function checkHemisphereChunks() {
  const a = window.spike;
  await a.render({ indirectMode: 'paths', causticMode: 'paths', samples: 1, gpuTiming: false });
  const originalSubmit = GPUQueue.prototype.submit;
  const originalRead = GpuTimer.prototype.read;
  let counts = { source: 0, maps: 0, sourceRead: 0, mapRead: 0 };
  GPUQueue.prototype.submit = function (commands) {
    const phase = a.stats().hemispheres.phase;
    if (phase === 'source') counts.source++;
    if (phase === 'maps') counts.maps++;
    return originalSubmit.call(this, commands);
  };
  GpuTimer.prototype.read = function (bytes) {
    const phase = a.stats().hemispheres.phase;
    if (phase === 'source') counts.sourceRead++;
    if (phase === 'maps') counts.mapRead++;
    return originalRead.call(this, bytes);
  };
  const rows = [];
  const render = async (settings) => {
    counts = { source: 0, maps: 0, sourceRead: 0, mapRead: 0 };
    const s = await a.render(settings);
    const h = s.hemispheres;
    if (!h.viewReused) {
      check(counts.maps === h.submissions + 1, 'Actual map submissions differ (capture included)');
      check(counts.mapRead === h.readbacks, 'Actual map timing reads differ');
      check(h.dispatches === Math.ceil((65 * 49) / 64), 'Partial map dispatch coverage');
      check(h.completedBatches === h.dispatches, 'Progress is not logical dispatch count');
      if (!h.sourceReused) {
        check(counts.source === h.sourceSubmissions, 'Actual source submissions differ');
        check(counts.sourceRead === h.sourceReadbacks, 'Actual source reads differ');
      }
      if (settings.hemisphereBatching === false)
        check(h.submissions === h.dispatches, 'Off must submit once/dispatch');
      if (settings.hemisphereBatching === true)
        check(h.submissions < h.dispatches, 'Small-scene chunks did not batch');
      const timed = s.gpuTiming && !document.querySelector('#gpu-timing').disabled;
      check(h.readbacks === (timed ? h.submissions : 0), 'Profiling readback policy');
      check(!h.scratchBytes, 'Transient buffer leak');
    }
    return { s, hash: await digest(await a.readRadiance()) };
  };
  try {
    await a.selectScene('tendrils-mirrors');
    await a.setResolution(65);
    const settings = {
      indirectMode: 'hemisphere-maps',
      causticMode: 'paths',
      hemisphereProjection: 'pyramid',
      hemisphereVisibility: 'rays',
      hemisphereSize: 8,
      hemisphereOriginalNormals: true,
      hemisphereIsolate: true,
      hemisphereGeometry: 'patches',
      hemisphereExtent: 0.4,
      samples: 4,
      bounces: 8,
      seed: 0,
      gpuTiming: false,
    };
    const cold = await render({ ...settings, hemisphereBatching: false });
    await a.render({ hemisphereOriginalNormals: false });
    const grouped = await render({ hemisphereOriginalNormals: true, hemisphereBatching: true });
    check(cold.hash === grouped.hash, 'Cold source changed pixels');
    for (const profile of [false, true])
      for (const [projection, visibility, size] of [
        ['cube', 'raster', 8],
        ['fisheye', 'raster', 8],
        ['fisheye-bounds', 'raster', 8],
        ['pyramid', 'raster', 8],
        ['pyramid', 'raster', 16],
        ['pyramid', 'rays', 8],
        ['pyramid', 'rays', 16],
      ]) {
        const off = await render({
          gpuTiming: profile,
          hemisphereProjection: projection,
          hemisphereVisibility: visibility,
          hemisphereSize: size,
          hemisphereBatching: false,
        });
        const on = await render({ hemisphereBatching: true });
        check(off.hash === on.hash, 'Chunking changed pixels');
        check(on.s.hemispheres.sourceReused, 'Chunking rebuilt source');
        rows.push({
          profile,
          projection,
          visibility,
          size,
          off: off.s.hemispheres,
          on: on.s.hemispheres,
          hash: on.hash,
        });
      }
    const warm = await a.render({ samples: 8, hemisphereIsolate: false });
    check(warm.hemispheres.viewReused, 'Samples/isolate rebaked view');
    let invalid = false;
    try {
      await a.render({ hemisphereBatching: 'yes' });
    } catch {
      invalid = true;
    }
    check(invalid, 'Invalid flag accepted');
    const control = document.querySelector('#hemisphere-batching');
    control.checked = false;
    control.dispatchEvent(new Event('change'));
    await a.idle();
    check(a.stats().hemisphereBatching === false, 'Checkbox not applied');
    // Cancel after the first bounded submission; no following chunk may be queued.
    const pending = a.render({ hemisphereBatching: true, hemisphereSize: 8 });
    for (let i = 0; i < 3000; i++) {
      const h = a.stats().hemispheres;
      if (h.phase === 'maps' && h.completedBatches > 0) break;
      await new Promise((r) => setTimeout(r, 1));
    }
    check(a.stats().hemispheres.phase === 'maps', 'Missed chunk cancellation point');
    a.dispose();
    let stopped = false;
    try {
      await pending;
    } catch {
      stopped = true;
    }
    check(
      stopped &&
        !a.stats().available &&
        !a.stats().hemispheres.scratchBytes &&
        !a.stats().hemispheres.secondaryBytes,
      'Chunk cancellation cleanup',
    );
    return { result: 'PASS', rows, coldHash: cold.hash };
  } finally {
    GPUQueue.prototype.submit = originalSubmit;
    GpuTimer.prototype.read = originalRead;
  }
}
export async function benchmarkHemisphereChunks(
  scenes = ['boxes', 'tendrils-mirrors'],
  profiles = [false, true],
) {
  const a = window.spike;
  const rows = [];
  for (const scene of scenes) {
    await a.render({ indirectMode: 'paths', causticMode: 'paths', samples: 1 });
    await a.selectScene(scene);
    await a.setResolution(256);
    await a.render({
      indirectMode: 'hemisphere-maps',
      hemisphereProjection: 'pyramid',
      hemisphereVisibility: 'raster',
      hemisphereBatching: true,
      hemisphereOriginalNormals: true,
      hemisphereIsolate: true,
      hemisphereGeometry: scene === 'boxes' ? 'source' : 'patches',
      hemisphereSize: 8,
      samples: 4,
      bounces: 8,
      seed: 0,
      denoise: false,
      causticMode: scene === 'boxes' ? 'paths' : 'mesh-photons',
      photonBudget: 65536,
      photonGather: 'indexed',
    });
    for (const profile of profiles)
      for (const visibility of ['raster', 'rays'])
        for (const size of [8, 16])
          for (let round = 0; round < 3; round++) {
            let reference = null;
            for (const batched of [false, true]) {
              console.log(
                `HEMI RAY CHUNK ${scene} ${profile} ${visibility}${size} ${round} ${batched}`,
              );
              const s = await a.render({
                gpuTiming: profile,
                hemisphereVisibility: visibility,
                hemisphereSize: size,
                hemisphereBatching: batched,
              });
              check(
                s.hemispheres.sourceReused && !s.hemispheres.viewReused,
                'Timed comparison did not rebake warm view',
              );
              check(
                !profile || s.hemispheres.readbacks > 0,
                'Profiling requested without timestamp feature',
              );
              const hash = await digest(await a.readRadiance());
              if (reference) check(hash === reference, 'Timed chunks changed pixels');
              else reference = hash;
              rows.push({
                scene,
                profile,
                visibility,
                size,
                round,
                batched,
                cache: s.hemispheres,
                hash,
              });
            }
          }
  }
  return { result: 'PASS', adapter: a.adapter, rows };
}

/** Exercise timestamp resolution during cold source lighting, not only warm maps. */
export async function checkHemisphereSourceChunks() {
  const a = window.spike;
  await a.render({ indirectMode: 'paths', causticMode: 'paths', samples: 1, gpuTiming: true });
  await a.selectScene('tendrils-mirrors');
  await a.setResolution(65);
  const submit = GPUQueue.prototype.submit;
  const read = GpuTimer.prototype.read;
  let submits = 0;
  let reads = 0;
  GPUQueue.prototype.submit = function (commands) {
    if (a.stats().hemispheres.phase === 'source') submits++;
    return submit.call(this, commands);
  };
  GpuTimer.prototype.read = function (bytes) {
    if (a.stats().hemispheres.phase === 'source') reads++;
    return read.call(this, bytes);
  };
  const rows = [];
  try {
    for (const batched of [false, true]) {
      await a.render({
        indirectMode: 'hemisphere-maps',
        hemisphereOriginalNormals: false,
        hemisphereProjection: 'pyramid',
        hemisphereVisibility: 'rays',
        hemisphereSize: 8,
        samples: 4,
      });
      submits = 0;
      reads = 0;
      const s = await a.render({
        indirectMode: 'hemisphere-maps',
        hemisphereOriginalNormals: true,
        hemisphereBatching: batched,
        hemisphereProjection: 'pyramid',
        hemisphereVisibility: 'rays',
        hemisphereSize: 8,
        hemisphereIsolate: true,
        samples: 4,
      });
      const h = s.hemispheres;
      check(!h.sourceReused, 'Expected cold source');
      check(
        h.sourceSubmissions === submits && h.sourceReadbacks === reads,
        'Actual source counters',
      );
      check(reads === submits && h.sourceGpuMs > 0, 'Cold source timing not resolved');
      check(
        batched ? submits < h.sourceDispatches : submits === h.sourceDispatches,
        'Source batching',
      );
      rows.push({ batched, cache: h, hash: await digest(await a.readRadiance()) });
    }
    check(rows[0].hash === rows[1].hash, 'Profiled cold source pixels changed');
    return { result: 'PASS', rows };
  } finally {
    GPUQueue.prototype.submit = submit;
    GpuTimer.prototype.read = read;
  }
}
