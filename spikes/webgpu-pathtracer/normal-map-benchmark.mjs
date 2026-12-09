// Native-only exploratory quality/timing comparison. Metrics use raw indirect records, never filtered output.
const check = (ok, message) => {
  if (!ok) throw Error(message);
};
const luminance = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
function indirect(guides, samples) {
  return Array.from({ length: guides.length / 16 }, (_, p) =>
    [0, 1, 2].map((j) => guides[p * 16 + j] / samples),
  );
}
function summary(image, mask) {
  const values = image
    .filter((_, i) => mask[i])
    .map(luminance)
    .sort((a, b) => a - b);
  const quantile = (q) => values[Math.min(values.length - 1, Math.floor(values.length * q))] ?? 0;
  return {
    pixels: values.length,
    mean: values.reduce((a, b) => a + b, 0) / Math.max(1, values.length),
    p99: quantile(0.99),
    p999: quantile(0.999),
    max: values.at(-1) ?? 0,
  };
}
function compare(image, reference, mask, threshold) {
  let error = 0;
  let power = 0;
  let bias = 0;
  let referenceMean = 0;
  let outliers = 0;
  for (let p = 0; p < image.length; p++)
    if (mask[p]) {
      const l = luminance(image[p]);
      const r = luminance(reference[p]);
      bias += l - r;
      referenceMean += r;
      if (l > threshold) outliers++;
      for (let j = 0; j < 3; j++) {
        error += (image[p][j] - reference[p][j]) ** 2;
        power += reference[p][j] ** 2;
      }
    }
  return {
    relativeRmse: Math.sqrt(error / Math.max(1e-20, power)),
    meanRelativeBias: bias / Math.max(1e-20, referenceMean),
    outliers,
    threshold,
  };
}
function picture(rgb, width, height, exposure) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);
  for (let p = 0; p < rgb.length; p++) {
    for (let j = 0; j < 3; j++) {
      const mapped = 1 - Math.exp(-Math.max(0, rgb[p][j]) * exposure);
      const srgb = mapped <= 0.0031308 ? 12.92 * mapped : 1.055 * mapped ** (1 / 2.4) - 0.055;
      image.data[p * 4 + j] = Math.round(255 * Math.min(1, Math.max(0, srgb)));
    }
    image.data[p * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
export async function benchmarkNormalMaps(
  width = 128,
  scenes = ['tendrils', 'tendrils-mirrors', 'tendrils-reflective'],
) {
  const a = window.spike;
  const rows = [];
  const references = [];
  const images = [];
  const adapter = a.adapter;
  for (const scene of scenes) {
    await a.render({
      indirectMode: 'one-bounce',
      causticMode: 'paths',
      photonGather: 'reference',
      shadowMode: 'rays',
      samples: 1,
      bounces: 8,
      denoise: true,
      gpuTiming: true,
    });
    await a.selectScene(scene);
    await a.setResolution(width);
    console.log(`NORMALMAP reference ${scene}`);
    const referenceStats = await a.render({
      indirectMode: 'one-bounce',
      causticMode: 'paths',
      photonGather: 'reference',
      samples: 1024,
      seed: 321,
      bounces: 8,
      denoise: true,
      gpuTiming: true,
    });
    check(
      referenceStats.timings.supported && referenceStats.timings.enabled,
      'Native benchmark requires timestamp support',
    );
    const referenceGuides = await a.readDenoiseGuides();
    const reference = indirect(referenceGuides, 1024);
    const baseMask = reference.map((_, p) => referenceGuides[p * 16 + 3] === 1);
    const referenceSummary = summary(reference, baseMask);
    const threshold = Math.max(0.0001, referenceSummary.p99 * 4);
    references.push({
      scene,
      ...referenceSummary,
      elapsedMs: referenceStats.elapsedMs,
      transportGpuMs: referenceStats.timings.compute?.totalMs ?? null,
      threshold,
    });
    images.push({
      label: `${scene}-reference-indirect`,
      dataURL: picture(reference, width, referenceStats.height, 4),
    });
    const pairs = [];
    for (const seed of [0, 1]) {
      const modes = seed === 0 ? [0, 4, 8] : [8, 4, 0];
      for (const size of modes) {
        console.log(`NORMALMAP measure ${scene} seed${seed} grid${size}`);
        const settings = {
          indirectMode: size ? 'normal-maps' : 'one-bounce',
          normalMapLighting: 'baked',
          normalMapSize: size || 8,
          normalMapExtent: 0.4,
          normalMapAngle: 0.8,
          normalMapSamples: 4,
          seed,
          photonGather: 'reference',
          denoise: true,
          bounces: 8,
        };
        const warm = await a.render({ ...settings, samples: 1 });
        const stats = await a.render({ ...settings, samples: 64 });
        const guides = await a.readDenoiseGuides();
        const values = indirect(guides, 64);
        const mask = baseMask.map((v, p) => v && guides[p * 16 + 3] === 1);
        const row = {
          scene,
          seed,
          size,
          samples: 64,
          elapsedMs: stats.elapsedMs,
          transportGpuMs: stats.timings.compute?.totalMs ?? null,
          filterGpuMs: stats.denoising.gpuMs,
          bake: size ? warm.normalMaps : null,
          cache: size ? stats.normalMaps : null,
          indirect: summary(values, mask),
          quality: compare(values, reference, mask, threshold),
        };
        check(
          values.every((v) => v.every(Number.isFinite)),
          'Nonfinite indirect values',
        );
        if (size) check(stats.normalMaps.reused, 'Timed render did not reuse cache');
        rows.push(row);
        pairs.push({ seed, size, values, mask, row });
        if (seed === 0) {
          const raw = await a.readRadiance();
          const total = Array.from({ length: raw.length / 4 }, (_, p) =>
            raw.slice(p * 4, p * 4 + 3),
          );
          images.push({
            label: `${scene}-${size || 'rays'}-total`,
            dataURL: picture(total, width, stats.height, 1),
          });
          images.push({
            label: `${scene}-${size || 'rays'}-indirect`,
            dataURL: picture(values, width, stats.height, 4),
          });
        }
      }
    }
    for (const pair of pairs)
      if (pair.size) {
        const exact = pairs.find((p) => p.seed === pair.seed && !p.size);
        let changed = 0;
        let total = 0;
        for (let p = 0; p < pair.values.length; p++)
          if (pair.mask[p] && exact.mask[p]) {
            total++;
            if (
              pair.values[p].some(
                (v, j) => Math.abs(v - exact.values[p][j]) > 1e-4 * Math.max(1, Math.abs(v)),
              )
            )
              changed++;
          }
        pair.row.changedPixels = changed;
        pair.row.comparedPixels = total;
      }
  }
  return {
    result: 'PASS',
    adapter,
    width,
    notes:
      '64-sample raw indirect vs noisy1024-sample one-bounce reference; two realizations; bake seed varies with image seed. Filter output not used. Indirect PNG exposure4.',
    references,
    rows,
    images,
  };
}
