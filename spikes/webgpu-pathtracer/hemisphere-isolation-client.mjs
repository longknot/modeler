/** Native A/B: rebake matching views, keep source warm, and audit graphics compilation. */
export async function checkHemisphereIsolation(verifyIsolation = true, profile = false) {
  const a = window.spike;
  const check = (value, message) => {
    if (!value) throw Error(message);
  };
  const calls = [];
  const proto = GPUDevice.prototype;
  const original = proto.createRenderPipelineAsync;
  const shaderOriginal = proto.createShaderModule;
  const shaderSources = new Set();
  proto.createShaderModule = function (descriptor) {
    if (descriptor.code.includes('struct HemiPatch')) shaderSources.add(descriptor.code);
    return shaderOriginal.call(this, descriptor);
  };
  proto.createRenderPipelineAsync = function (descriptor) {
    if (descriptor.vertex.entryPoint === 'hemiVertex')
      calls.push({
        entry: descriptor.fragment.entryPoint,
        vertex: descriptor.vertex.constants?.HEMI_COVERAGE,
        fragment: descriptor.fragment.constants?.HEMI_COVERAGE,
      });
    return original.call(this, descriptor);
  };
  try {
    await a.render({ indirectMode: 'paths', causticMode: 'paths', samples: 1, gpuTiming: profile });
    await a.selectScene('tendrils-mirrors');
    await a.setResolution(256);
    const settings = {
      indirectMode: 'hemisphere-maps',
      causticMode: 'paths',
      hemisphereSize: 8,
      hemisphereGeometry: 'patches',
      hemisphereExtent: 0.4,
      hemisphereMirrors: false,
      hemisphereOriginalNormals: false,
      hemisphereIsolate: false,
      samples: 4,
      bounces: 8,
      seed: 0,
      shadows: true,
      shadowMode: 'rays',
      denoise: false,
      gpuTiming: profile,
    };
    const cold = await a.render({ ...settings, hemisphereProjection: 'cube' });
    if (verifyIsolation)
      check(
        calls.length === 1 && calls[0].vertex === 0 && calls[0].fragment === 0,
        'Legacy mode eagerly compiled coverage or omitted specialization',
      );
    const rows = [];
    // Each projection switch invalidates the view, not the warmed source cache.
    for (let round = 0; round < (profile ? 2 : 4); round++)
      for (const projection of ['fisheye', 'cube']) {
        const s = await a.render({ hemisphereProjection: projection });
        check(
          s.hemispheres.sourceReused && !s.hemispheres.viewReused,
          'A/B did not rebake warm view',
        );
        check(!s.hemispheres.scratchBytes, 'View scratch leaked');
        const image = new Float32Array(await a.readRadiance());
        check(image.every(Number.isFinite), 'Non-finite legacy radiance');
        const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', image.buffer)))
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('');
        rows.push({ projection, round, hash, elapsed: s.elapsedMs, cache: s.hemispheres });
      }
    if (verifyIsolation) {
      check(calls.length === 1, 'Cube/fisheye did not share legacy graphics pipeline');
      await a.render({ hemisphereProjection: 'fisheye-bounds' });
      check(
        calls.length === 2 && calls[1].vertex === 1 && calls[1].fragment === 1,
        'Coverage graphics pipeline was not compiled lazily with both stages specialized',
      );
      await a.render({ hemisphereIsolate: true });
      await a.render({ causticMode: 'mesh-photons', photonBudget: 512 });
      await a.render({ hemisphereProjection: 'fisheye', hemisphereIsolate: false });
      check(calls.length === 2, 'Photon/isolate/projection changes recompiled graphics variants');
      const before = a.stats().hemispheres.viewBuilds;
      const warm = await a.render({ samples: 8 });
      check(
        warm.hemispheres.viewBuilds === before && warm.hemispheres.viewReused,
        'Sample change rebuilt map',
      );
    }
    const moduleHashes = await Promise.all(
      [...shaderSources].map(async (code) =>
        Array.from(
          new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code))),
        )
          .map((v) => v.toString(16).padStart(2, '0'))
          .join(''),
      ),
    );
    return {
      result: 'PASS',
      adapter: a.adapter,
      cold: cold.hemispheres,
      calls,
      rows,
      moduleHashes,
    };
  } finally {
    proto.createRenderPipelineAsync = original;
    proto.createShaderModule = shaderOriginal;
  }
}
