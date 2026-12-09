export async function renderCases(page, library) {
  return page.evaluate(async (library) => {
    const { createModeler } = await import(`${library}/index.ts`);
    const { createWebGPUPathTracerBackend: create } = await import(`${library}/render/index.ts`);
    const rows = [];
    for (const [sample, photons, samples] of [
      ['trace-shadows.mdg', false, 16],
      ['trace-mirror-spheres-64.mdg', true, 16],
      ['trace-metallic-tendrils.mdg', true, 8],
    ]) {
      const started = performance.now();
      const backend = await create(document.createElement('canvas'), {
        features: ['shadows'],
        captureSamples: samples,
        maxSurfaceInteractions: 8,
        indirectLighting: photons
          ? { mode: 'bvh-normal-maps', resolution: 8 }
          : { mode: 'stochastic' },
        photonMapping: photons
          ? { mode: 'caustics', photons: 16384, radius: 0.2, maxReflections: 4 }
          : { mode: 'off' },
      });
      const readyMs = performance.now() - started;
      const model = createModeler({ backend });
      try {
        const source = await (await fetch(`/samples/${sample}`)).text();
        model.resize(96, 96, 1);
        const compileStarted = performance.now();
        const compiled = model.compile(source);
        if (!compiled.ok) throw Error(JSON.stringify(compiled));
        const compileMs = performance.now() - compileStarted;
        const firstStarted = performance.now();
        const first = await backend.capturePixels(96, 96);
        const firstCaptureMs = performance.now() - firstStarted;
        const warmStarted = performance.now();
        const second = await backend.capturePixels(96, 96);
        const warmCaptureMs = performance.now() - warmStarted;
        if (!first.every((v, i) => v === second[i]))
          throw Error('Fixed-seed capture is not repeatable');
        let colored = 0;
        for (let i = 0; i < first.length; i += 4)
          if (first[i] + first[i + 1] + first[i + 2] > 20) colored++;
        if (colored < 100) throw Error('Rendered scene is empty');
        const stats = backend.getPhotonMappingStats();
        if (photons && (!stats.deposits || stats.targets < 64)) throw Error('Photon cache missing');
        if (photons && sample.includes('tendrils') && stats.targets < 1000)
          throw Error('Mesh photon targets missing');
        const before = stats.builds;
        model.orbit(0.02, 0);
        model.resize(80, 80, 1);
        await backend.capturePixels(32, 32);
        if (backend.getPhotonMappingStats().builds !== before)
          throw Error('Camera/resize rebuilt photons');
        const canvas = document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 96;
        canvas
          .getContext('2d')
          .putImageData(new ImageData(new Uint8ClampedArray(first), 96, 96), 0, 0);
        const info = backend.device.adapterInfo;
        rows.push({
          sample,
          width: 96,
          samples,
          readyMs,
          compileMs,
          firstCaptureMs,
          warmCaptureMs,
          colored,
          repeatable: true,
          cameraCacheReuse: true,
          stats,
          adapter: info
            ? {
                vendor: info.vendor,
                architecture: info.architecture,
                isFallbackAdapter: info.isFallbackAdapter ?? null,
              }
            : null,
          png: canvas.toDataURL('image/png').split(',')[1],
          pixels: Array.from(first),
        });
      } finally {
        model.dispose();
      }
    }
    return rows;
  }, library);
}
