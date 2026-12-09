import { compare } from './photon-benchmark.mjs';
const check = (value, message) => {
  if (!value) throw Error(message);
};
/** Cache/memory/feature regression checks; run separately from timed comparisons. */
export async function checkPyramid() {
  const a = window.spike;
  const calls = [];
  const proto = GPUDevice.prototype;
  const original = proto.createRenderPipelineAsync;
  proto.createRenderPipelineAsync = function (descriptor) {
    calls.push(descriptor.vertex.entryPoint);
    return original.call(this, descriptor);
  };
  try {
    await a.render({ indirectMode: 'paths', causticMode: 'paths', samples: 1, gpuTiming: false });
    await a.selectScene('tendrils-mirrors');
    await a.setResolution(128);
    const settings = {
      indirectMode: 'hemisphere-maps',
      hemisphereSize: 8,
      samples: 4,
      bounces: 8,
      hemisphereOriginalNormals: false,
      hemisphereMirrors: false,
      hemisphereIsolate: false,
    };
    await a.render({ ...settings, hemisphereProjection: 'cube' });
    const straight = await a.render({ hemisphereProjection: 'fisheye' });
    check(!calls.includes('hemiPyramidVertex'), 'Pyramid compiled in legacy mode');
    const s = await a.render({ hemisphereProjection: 'pyramid' });
    check(
      s.hemispheres.sourceReused && !s.hemispheres.viewReused,
      'Pyramid source/view invalidation',
    );
    check(
      s.hemispheres.scratchPeakBytes === straight.hemispheres.scratchPeakBytes + 4096,
      'Pyramid scratch table size',
    );
    check(
      !s.hemispheres.scratchBytes && s.hemispheres.viewBytes === 128 * 96 * 32,
      'Pyramid retained scratch or changed pixel cache',
    );
    const warm = await a.render({ samples: 8, hemisphereIsolate: true });
    check(warm.hemispheres.viewReused, 'Pyramid samples/isolate rebuilt view');
    await a.render({ causticMode: 'mesh-photons', photonBudget: 512 });
    const secondary = await a.render({ hemisphereMirrors: true });
    check(secondary.hemispheres.sourceReused, 'Secondary rebuilt source');
    const large = await a.render({ hemisphereSize: 16 });
    check(large.hemispheres.sourceReused, 'Map size rebuilt source');
    const image = await a.readRadiance();
    check(
      image.every(Number.isFinite) && image.some((v, i) => i % 4 !== 3 && v > 0),
      'Invalid pyramid RGB',
    );
    await a.render({ hemisphereMirrors: false });
    await a.selectScene('ball-mirrors');
    await a.render({
      indirectMode: 'hemisphere-maps',
      hemisphereProjection: 'pyramid',
      hemisphereIsolate: false,
    });
    const ball = await a.readRadiance();
    check(
      ball.every(Number.isFinite) && ball.some((v, i) => i % 4 !== 3 && v > 0),
      'Invalid analytic BALL map',
    );
    check(
      calls.filter((name) => name === 'hemiPyramidVertex').length === 1,
      'Pyramid graphics recompiled',
    );
    await a.selectScene('tendrils-mirrors');
    await a.render({
      indirectMode: 'hemisphere-maps',
      hemisphereProjection: 'pyramid',
      hemisphereSize: 16,
    });
    const pending = a.render({ hemisphereSize: 8 });
    for (let i = 0; i < 3000; i++) {
      const phase = a.stats().hemispheres;
      if (phase.phase === 'maps' && phase.completedBatches > 0) break;
      await new Promise((r) => setTimeout(r, 1));
    }
    check(a.stats().hemispheres.phase === 'maps', 'Missed pyramid active bake');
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
      'Pyramid disposal leaked',
    );
    return { result: 'PASS', calls, cache: s.hemispheres };
  } finally {
    proto.createRenderPipelineAsync = original;
  }
}
/** Native driver uses these two helpers so it can save matching full/isolate images. */
export async function preparePyramidBenchmark(scene, profile = true) {
  const a = window.spike;
  await a.render({
    indirectMode: 'paths',
    causticMode: 'paths',
    samples: 1,
    gpuTiming: profile,
    denoise: false,
  });
  await a.selectScene(scene);
  await a.setResolution(256);
  await a.render({
    indirectMode: 'paths',
    causticMode: scene === 'boxes' ? 'paths' : 'mesh-photons',
    photonGather: 'indexed',
    photonBudget: 65536,
    photonRadius: 0.2,
    samples: 1024,
    bounces: 8,
    seed: 321,
    gpuTiming: profile,
    hemisphereMirrors: false,
    hemisphereOriginalNormals: false,
    hemisphereIsolate: false,
  });
  window.pyramidReference = await a.readRadiance();
  await a.render({
    indirectMode: 'hemisphere-maps',
    hemisphereProjection: 'cube',
    hemisphereSize: 8,
    hemisphereGeometry: 'patches',
    hemisphereExtent: 0.4,
    samples: 16,
    seed: 0,
  });
  return { adapter: a.adapter, referenceSamples: 1024, width: 256 };
}
export async function samplePyramidBenchmark(projection, size) {
  const a = window.spike;
  const s = await a.render({ hemisphereProjection: projection, hemisphereSize: size });
  check(
    s.hemispheres.sourceReused && !s.hemispheres.viewReused,
    'Benchmark did not rebake a warm source',
  );
  const image = await a.readRadiance();
  check(image.every(Number.isFinite) && !s.hemispheres.scratchBytes, 'Benchmark output invalid');
  return {
    quality: compare(image, window.pyramidReference),
    elapsed: s.elapsedMs,
    cache: s.hemispheres,
  };
}
