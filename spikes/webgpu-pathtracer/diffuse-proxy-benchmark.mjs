// Native-only timing helper. Readbacks/errors are outside measured render intervals.
export async function benchmarkDiffuseProxies(width = 384) {
  const api = window.spike;
  const results = [];
  for (const scene of ['tendrils', 'tendrils-mirrors']) {
    await api.render({
      indirectMode: 'one-bounce',
      shadowMode: 'rays',
      samples: 8,
      bounces: 3,
      seed: 12345,
      gpuTiming: true,
    });
    await api.setResolution(width);
    await api.selectScene(scene);
    await api.idle();
    const variants = [
      { indirectMode: 'one-bounce', proxyAngle: 0.2 },
      { indirectMode: 'bvh-proxies', proxyAngle: 0.1 },
      { indirectMode: 'bvh-proxies', proxyAngle: 0.2 },
      { indirectMode: 'bvh-proxies', proxyAngle: 0.4 },
    ];
    for (const variant of variants) await api.render({ ...variant, samples: 2, proxySamples: 4 });
    // Full-size conditioning and a separate seed before measured pairs.
    for (const variant of variants) await api.render({ ...variant, samples: 64, seed: 12346 });
    for (const seed of [0, 1]) {
      const order = seed === 0 ? variants : [...variants].reverse();
      const pairs = [];
      let reference;
      for (const variant of order) {
        const stats = await api.render({ ...variant, samples: 64, seed });
        const pixels = await api.readRadiance();
        if (!pixels.every(Number.isFinite)) throw Error('Invalid benchmark image');
        const row = {
          scene,
          seed,
          ...variant,
          wallMs: stats.elapsedMs,
          gpuMs: stats.timings.compute?.totalMs ?? null,
          preparation: stats.diffuseProxies,
          uploads: stats.uploads,
          builds: stats.bvhBuilds,
        };
        pairs.push({ row, pixels });
        if (variant.indirectMode === 'one-bounce') reference = pixels;
      }
      for (const { row, pixels } of pairs) {
        let error = 0;
        let power = 0;
        let maxError = 0;
        let channels = 0;
        for (let i = 0; i < pixels.length; i++)
          if (i % 4 !== 3) {
            const d = pixels[i] - reference[i];
            error += d * d;
            power += reference[i] * reference[i];
            maxError = Math.max(maxError, Math.abs(d));
            channels++;
          }
        results.push({
          ...row,
          rmse: Math.sqrt(error / channels),
          relativeRmse: Math.sqrt(error / Math.max(power, 1e-20)),
          maxError,
        });
      }
    }
  }
  return { result: 'PASS', adapter: api.adapter, width, results };
}
