// Native GPU comparison. Preparation is included in elapsed times and reported separately.
export async function benchmarkSurfaceProbes(width = 256, budget = 64) {
  const a = window.spike;
  const rows = [];
  await a.setResolution(width);
  for (const scene of ['probe-mirrors', 'tendrils-mirrors']) {
    await a.render({
      indirectMode: 'one-bounce',
      samples: 1,
      denoise: false,
      shadowMode: 'rays',
      probeBudget: budget,
      probeSimplified: true,
      bounces: 3,
      gpuTiming: true,
    });
    await a.selectScene(scene);
    await a.idle();
    await a.render({ samples: 512, seed: 321 });
    const reference = await a.readRadiance();
    for (const seed of [0, 1]) {
      for (const mode of ['one-bounce', 'surface-probes']) {
        const stats = await a.render({ indirectMode: mode, samples: 16, seed });
        const image = await a.readRadiance();
        let error = 0;
        let energy = 0;
        let outliers = 0;
        let maxError = 0;
        for (let p = 0; p < image.length / 4; p++) {
          let luminance = 0;
          let refLuminance = 0;
          for (let c = 0; c < 3; c++) {
            const i = p * 4 + c;
            error += (image[i] - reference[i]) ** 2;
            energy += reference[i] ** 2;
            luminance += image[i] * [0.2126, 0.7152, 0.0722][c];
            refLuminance += reference[i] * [0.2126, 0.7152, 0.0722][c];
          }
          if (luminance > refLuminance * 4 && luminance - refLuminance > 0.5) outliers++;
          maxError = Math.max(maxError, luminance - refLuminance);
        }
        rows.push({
          scene,
          seed,
          mode,
          relativeRmse: Math.sqrt(error / energy),
          outliers,
          maxPositiveLuminanceError: maxError,
          elapsedMs: stats.elapsedMs,
          compute: stats.timings.compute,
          probes: stats.surfaceProbes,
        });
      }
    }
    const before = a.stats().surfaceProbes.builds;
    const reused = await a.render({ samples: 64 });
    rows.push({
      scene,
      reuse: true,
      buildsPreserved: reused.surfaceProbes.builds === before,
      elapsedMs: reused.elapsedMs,
      compute: reused.timings.compute,
      probes: reused.surfaceProbes,
    });
  }
  return { adapter: a.adapter, rows };
}
