// Run manually on the native adapter with other verification jobs finished.
// Readbacks/error metrics are outside measured render intervals.
export async function benchmarkDenoise(width = 384) {
  const api = window.spike;
  await api.setResolution(width);
  const rows = [];
  for (const scene of ['tendrils', 'tendrils-mirrors']) {
    await api.render({
      denoise: false,
      samples: 1,
      bounces: 3,
      indirectMode: 'paths',
      shadowMode: 'rays',
      gpuTiming: true,
    });
    await api.selectScene(scene);
    await api.render({ denoise: true, samples: 4, seed: 12346 });
    await api.render({ denoise: false, samples: 256, seed: 321 });
    const reference = await api.readRadiance();
    for (const seed of [0, 1]) {
      for (const denoise of seed ? [true, false] : [false, true]) {
        const stats = await api.render({ denoise, samples: 16, seed });
        const raw = await api.readRadiance();
        const image = denoise ? await api.readRadiance(true) : raw;
        const guides = denoise ? await api.readDenoiseGuides() : null;
        let error = 0;
        let rawError = 0;
        let energy = 0;
        let eligibleError = 0;
        let eligibleRawError = 0;
        let eligibleEnergy = 0;
        let eligible = 0;
        let mirrors = 0;
        const firstMirror = stats.triangles - stats.mirrorTriangles;
        for (let p = 0; p < image.length / 4; p++) {
          const valid = guides?.[p * 16 + 3] === 1;
          if (valid) eligible++;
          const triangle = guides ? guides[p * 16 + 7] - 1 : -1;
          if (triangle >= firstMirror && triangle < stats.triangles) {
            mirrors++;
            if (valid) throw Error('Primary mirror eligible for filtering');
            for (let c = 0; c < 3; c++)
              if (image[p * 4 + c] !== raw[p * 4 + c]) throw Error('Primary mirror blurred');
          }
          for (let c = 0; c < 3; c++) {
            const i = p * 4 + c;
            const a = (image[i] - reference[i]) ** 2;
            const b = (raw[i] - reference[i]) ** 2;
            error += a;
            rawError += b;
            energy += reference[i] ** 2;
            if (valid) {
              eligibleError += a;
              eligibleRawError += b;
              eligibleEnergy += reference[i] ** 2;
            }
          }
        }
        rows.push({
          scene,
          seed,
          denoise,
          elapsedMs: stats.elapsedMs,
          transportGpu: stats.timings.compute,
          denoising: stats.denoising,
          relativeRmse: Math.sqrt(error / energy),
          rawRelativeRmse: Math.sqrt(rawError / energy),
          eligible,
          mirrors,
          pixels: image.length / 4,
          eligibleRelativeRmse: Math.sqrt(eligibleError / eligibleEnergy),
          eligibleRawRelativeRmse: Math.sqrt(eligibleRawError / eligibleEnergy),
        });
      }
    }
  }
  return rows;
}
