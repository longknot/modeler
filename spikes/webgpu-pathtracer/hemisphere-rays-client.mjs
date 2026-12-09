import { compare } from './photon-benchmark.mjs';
const check = (value, message) => {
  if (!value) throw Error(message);
};
export async function checkRayVisibility(noClip = false) {
  const a = window.spike;
  const proto = GPUDevice.prototype;
  const renderOriginal = proto.createRenderPipelineAsync;
  const textureOriginal = proto.createTexture;
  const graphics = [];
  const textures = [];
  proto.createRenderPipelineAsync = function (d) {
    graphics.push(d.vertex.entryPoint);
    return renderOriginal.call(this, d);
  };
  proto.createTexture = function (d) {
    textures.push(d);
    return textureOriginal.call(this, d);
  };
  try {
    await a.render({
      indirectMode: 'paths',
      causticMode: 'paths',
      samples: 1,
      gpuTiming: false,
      denoise: false,
    });
    await a.selectScene('tendrils-mirrors');
    await a.setResolution(128);
    if (noClip) {
      const select = document.querySelector('#indirect-mode');
      select.value = 'hemisphere-maps';
      select.dispatchEvent(new Event('change'));
      await a.idle();
      check(
        a.stats().hemisphereVisibility === 'rays' && a.stats().hemisphereProjection === 'pyramid',
        'No-clip UI fallback',
      );
    }
    const s = await a.render({
      indirectMode: 'hemisphere-maps',
      hemisphereProjection: 'pyramid',
      hemisphereVisibility: 'rays',
      hemisphereGeometry: 'patches',
      hemisphereSize: 8,
      samples: 4,
      bounces: 8,
      hemisphereIsolate: false,
      hemisphereMirrors: false,
      hemisphereOriginalNormals: false,
    });
    check(!graphics.length && !textures.length, 'Ray mode allocated graphics/atlas');
    check(
      !s.hemispheres.scratchBytes && s.hemispheres.viewBytes === 128 * 96 * 32,
      'Ray scratch/view memory',
    );
    const first = await a.readRadiance();
    check(
      first.every(Number.isFinite) && first.some((v, i) => i % 4 !== 3 && v > 0),
      'Invalid ray RGB',
    );
    const warm = await a.render({ samples: 8, hemisphereIsolate: true });
    check(warm.hemispheres.viewReused, 'Samples/isolate rebaked rays');
    const restored = await a.render({ samples: 4, hemisphereIsolate: false });
    check(restored.hemispheres.viewReused, 'Restore rebuilt view');
    const exact = await a.readRadiance();
    check(
      exact.every((v, i) => v === first[i]),
      'Ray deterministic cache restore',
    );
    if (!noClip) {
      const raster = await a.render({ hemisphereVisibility: 'raster' });
      check(raster.hemispheres.sourceReused, 'Visibility rebuilt source');
      const ray = await a.render({ hemisphereVisibility: 'rays' });
      check(ray.hemispheres.sourceReused && !ray.hemispheres.viewReused, 'Ray visibility cache');
      check(
        ray.hemispheres.scratchPeakBytes === raster.hemispheres.scratchPeakBytes - 81920,
        'Ray retained atlas scratch',
      );
      check(
        graphics.length === 1 && graphics[0] === 'hemiPyramidVertex',
        'Unexpected graphics variants',
      );
      // User projection change should restore raster rather than leave invalid settings.
      const projection = document.querySelector('#hemisphere-projection');
      projection.value = 'fisheye';
      projection.dispatchEvent(new Event('change'));
      await a.idle();
      check(a.stats().hemisphereVisibility === 'raster', 'Projection UI did not restore raster');
      await a.render({ hemisphereProjection: 'pyramid', hemisphereVisibility: 'rays' });
    } else {
      check(
        document.querySelector('#hemisphere-visibility option[value="raster"]').disabled,
        'No-clip raster UI enabled',
      );
    }
    for (const bad of [
      { hemisphereVisibility: 'unknown' },
      { hemisphereProjection: 'fisheye' },
      { hemisphereVisibility: 'raster', ...(!noClip ? { hemisphereVisibility: 'unknown' } : {}) },
    ]) {
      let rejected = false;
      try {
        await a.render(bad);
      } catch {
        rejected = true;
      }
      check(rejected, 'Invalid visibility combination accepted');
    }
    await a.render({ causticMode: 'mesh-photons', photonBudget: 512 });
    const secondary = await a.render({ hemisphereMirrors: true });
    check(secondary.hemispheres.sourceReused, 'Secondary rebuilt source');
    const full = await a.readRadiance();
    check(full.every(Number.isFinite), 'Secondary ray RGB');
    await a.selectScene('boxes');
    const source = await a.render({
      indirectMode: 'hemisphere-maps',
      hemisphereVisibility: 'rays',
      hemisphereProjection: 'pyramid',
      hemisphereGeometry: 'source',
      hemisphereOriginalNormals: true,
      hemisphereSize: 8,
    });
    check(source.hemispheres.diffusePatches === 28, 'Ray source geometry changed');
    const size = await a.render({ hemisphereSize: 16 });
    check(
      size.hemispheres.sourceReused && size.hemispheres.dispatches === 192,
      'Ray16 query batching/source reuse',
    );
    await a.selectScene('tendrils-mirrors');
    await a.render({
      indirectMode: 'hemisphere-maps',
      hemisphereGeometry: 'patches',
      hemisphereOriginalNormals: false,
      hemisphereSize: 8,
    });
    const pending = a.render({ hemisphereSize: 16 });
    for (let i = 0; i < 3000; i++) {
      const h = a.stats().hemispheres;
      if (h.phase === 'maps' && h.completedBatches > 0) break;
      await new Promise((r) => setTimeout(r, 1));
    }
    check(a.stats().hemispheres.phase === 'maps', 'Missed active ray bake');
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
      'Ray disposal leaked',
    );
    return { result: 'PASS', noClip, graphics, initial: s.hemispheres };
  } finally {
    proto.createRenderPipelineAsync = renderOriginal;
    proto.createTexture = textureOriginal;
  }
}
export async function benchmarkRayVisibility() {
  const a = window.spike;
  const rows = [];
  const images = [];
  for (const scene of ['boxes', 'tendrils-mirrors']) {
    console.log(`HEMI RAY BEGIN ${scene}`);
    await a.render({
      indirectMode: 'paths',
      causticMode: 'paths',
      samples: 1,
      gpuTiming: true,
      denoise: false,
    });
    await a.selectScene(scene);
    await a.setResolution(256);
    const settings = {
      indirectMode: 'hemisphere-maps',
      hemisphereProjection: 'pyramid',
      hemisphereVisibility: 'raster',
      hemisphereGeometry: scene === 'boxes' ? 'source' : 'patches',
      hemisphereExtent: 0.4,
      hemisphereOriginalNormals: true,
      hemisphereMirrors: false,
      hemisphereIsolate: true,
      hemisphereSize: 16,
      samples: 16,
      bounces: 8,
      seed: 0,
      gpuTiming: true,
      shadowMode: 'rays',
      causticMode: scene === 'boxes' ? 'paths' : 'mesh-photons',
      photonBudget: 65536,
      photonRadius: 0.2,
      photonGather: 'indexed',
    };
    await a.render(settings);
    const references = new Map();
    for (let round = 0; round < 3; round++)
      for (const [visibility, size] of [
        ['raster', 8],
        ['rays', 8],
        ['raster', 16],
        ['rays', 16],
      ]) {
        console.log(`HEMI RAY ${scene} ${round} ${visibility}${size}`);
        const s = await a.render({ hemisphereVisibility: visibility, hemisphereSize: size });
        check(
          s.hemispheres.sourceReused && !s.hemispheres.viewReused,
          'Timed visibility did not rebake warm source',
        );
        const image = await a.readRadiance();
        check(image.every(Number.isFinite), 'Timed image non-finite');
        if (visibility === 'raster') references.set(size, image);
        const difference = visibility === 'rays' ? compare(image, references.get(size)) : null;
        rows.push({
          scene,
          round,
          visibility,
          size,
          cache: s.hemispheres,
          elapsed: s.elapsedMs,
          difference,
        });
        if (round === 0)
          images.push({
            label: `${scene}-${visibility}${size}`,
            data: document.querySelector('#canvas').toDataURL('image/png'),
          });
      }
  }
  return { result: 'PASS', adapter: a.adapter, rows, images };
}
