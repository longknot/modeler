export async function gpuProbes(page, library) {
  return page.evaluate(async (library) => {
    const scripts = library.replace(/\/src$/, '/scripts');
    const { createWebGPUPathTracerBackend: create } = await import(`${library}/render/index.ts`);
    const { photonChainProbe } = await import(`${scripts}/photon-chain-probe-client.mjs`);
    const { photonIndexProbe } = await import(`${scripts}/photon-index-probe-client.mjs`);
    const { photonTransportProbe } = await import(`${scripts}/photon-transport-probe-client.mjs`);
    const identity = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const diffuse = {
      model: 'surface-v1',
      baseColor: [0.6, 0.3, 0.15],
      reflectivity: 0,
      metallicity: 0,
      transmission: 0,
      glossiness: 1,
      ior: 1.5,
      emission: [0, 0, 0],
    };
    const quad = (r, z) => [
      -r,
      -r,
      z,
      1,
      r,
      -r,
      z,
      1,
      r,
      r,
      z,
      1,
      -r,
      -r,
      z,
      1,
      r,
      r,
      z,
      1,
      -r,
      r,
      z,
      1,
    ];
    const geometry = {
      positions: Float32Array.from([...quad(3, 0), ...quad(0.5, -2)]),
      normals: Float32Array.from(Array(12).fill([0, 0, 1]).flat()),
      colors: new Float32Array(48).fill(1),
      weights: new Float32Array(48),
      bones: new Uint16Array(12),
      materials: [diffuse, { ...diffuse, baseColor: [1, 1, 1], reflectivity: 1 }],
      materialIds: Uint32Array.from([0, 0, 1, 1]),
    };
    const backend = await create(document.createElement('canvas'), {
      captureSamples: 1,
      maxSurfaceInteractions: 4,
      photonMapping: { mode: 'caustics', photons: 16384 },
    });
    try {
      backend.upload(geometry);
      backend.render({
        viewProjection: identity,
        lights: [{ position: [0, 0, -1], color: [10, 6, 2], radius: 0 }],
      });
      await backend.capturePixels(1, 1);
      const cache = backend.photonCache;
      const flux = [0, 0, 0];
      for (let i = 0; i < cache.deposits; i++)
        for (let k = 0; k < 3; k++) flux[k] += cache.data[cache.data[4] * 4 + i * 16 + 8 + k];
      const solidAngle = 4 * Math.atan(0.25 / Math.sqrt(1.5));
      const relativeErrors = flux.map((v, k) => Math.abs(v / ([10, 6, 2][k] * solidAngle) - 1));
      if (relativeErrors.some((v) => v > 0.02))
        throw Error(`Native point-flux oracle failed ${JSON.stringify({ flux, relativeErrors })}`);
      return {
        pointFlux: { deposits: cache.deposits, flux, solidAngle, relativeErrors },
        chains: await photonChainProbe(backend.device),
        index: await photonIndexProbe(backend.device),
        transport: await photonTransportProbe(create),
      };
    } finally {
      backend.dispose();
    }
  }, library);
}
