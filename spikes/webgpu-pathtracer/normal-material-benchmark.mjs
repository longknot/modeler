// Native-only. Source preparation and transport are separated; raw indirect data comes from guides.
const check = (ok, message) => {
  if (!ok) throw Error(message);
};
const lum = (v) => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
const indirect = (g, s) =>
  Array.from({ length: g.length / 16 }, (_, p) => [0, 1, 2].map((j) => g[p * 16 + j] / s));
function metrics(image, reference, mask, threshold) {
  const values = [];
  let e = 0;
  let power = 0;
  let total = 0;
  let refTotal = 0;
  let tail = 0;
  for (let p = 0; p < image.length; p++)
    if (mask[p]) {
      const v = lum(image[p]);
      values.push(v);
      total += v;
      refTotal += lum(reference[p]);
      if (v > threshold) tail++;
      for (let j = 0; j < 3; j++) {
        e += (image[p][j] - reference[p][j]) ** 2;
        power += reference[p][j] ** 2;
      }
    }
  values.sort((a, b) => a - b);
  return {
    pixels: values.length,
    mean: total / Math.max(1, values.length),
    meanBias: (total - refTotal) / Math.max(1e-20, refTotal),
    relativeRmse: Math.sqrt(e / Math.max(power, 1e-20)),
    p99: values[Math.floor(values.length * 0.99)] ?? 0,
    p999: values[Math.floor(values.length * 0.999)] ?? 0,
    max: values.at(-1) ?? 0,
    outliers: tail,
    threshold,
  };
}
function picture(rgb, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  rgb.forEach((v, p) => {
    v.forEach((c, j) => {
      const x = 1 - Math.exp(-Math.max(0, c) * 4);
      image.data[p * 4 + j] = Math.round(
        255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055),
      );
    });
    image.data[p * 4 + 3] = 255;
  });
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
export async function benchmarkMaterialNormals(width = 256) {
  const a = window.spike;
  const rows = [];
  const preparations = [];
  const images = [];
  await a.render({
    indirectMode: 'one-bounce',
    causticMode: 'paths',
    photonGather: 'reference',
    shadowMode: 'rays',
    bounces: 8,
    denoise: true,
    gpuTiming: true,
    samples: 1,
  });
  await a.selectScene('tendrils-mirrors');
  await a.setResolution(width);
  console.log('NORMALMAP runtime material reference');
  const refStats = await a.render({
    indirectMode: 'one-bounce',
    photonGather: 'reference',
    samples: 1024,
    seed: 321,
    denoise: true,
    gpuTiming: true,
  });
  check(
    refStats.timings.supported && refStats.timings.enabled,
    'Native timestamp feature required',
  );
  const refGuides = await a.readDenoiseGuides();
  const reference = indirect(refGuides, 1024);
  const mask = reference.map((_, p) => refGuides[p * 16 + 3] === 1);
  const sorted = reference
    .filter((_, p) => mask[p])
    .map(lum)
    .sort((a, b) => a - b);
  const threshold = 4 * (sorted[Math.floor(sorted.length * 0.99)] ?? 0);
  images.push({
    label: 'runtime-material-reference',
    dataURL: picture(reference, width, refStats.height),
  });
  const variants = [
    { name: 'one-bounce', indirectMode: 'one-bounce', size: 8, lighting: 'material' },
    { name: 'material4', indirectMode: 'normal-maps', size: 4, lighting: 'material' },
    { name: 'material8', indirectMode: 'normal-maps', size: 8, lighting: 'material' },
    { name: 'baked8', indirectMode: 'normal-maps', size: 8, lighting: 'baked' },
  ];
  for (const seed of [0, 1])
    for (const variant of seed ? [...variants].reverse() : variants) {
      console.log(`NORMALMAP runtime material prep ${seed} ${variant.name}`);
      const warm = await a.render({
        indirectMode: variant.indirectMode,
        normalMapLighting: variant.lighting,
        normalMapSize: variant.size,
        normalMapStorage: 'rgb8',
        normalMapExtent: 0.4,
        normalMapAngle: 0.8,
        normalMapSamples: 4,
        seed,
        samples: 1,
      });
      preparations.push({
        seed,
        name: variant.name,
        elapsedMs: warm.elapsedMs,
        cache: variant.indirectMode === 'normal-maps' ? warm.normalMaps : null,
      });
      const reads = warm.normalMaps.dataReadbacks;
      for (const samples of [64, 256, 1024]) {
        console.log(`NORMALMAP runtime material render ${seed} ${variant.name} ${samples}`);
        const s = await a.render({ samples });
        const g = await a.readDenoiseGuides();
        const values = indirect(g, samples);
        check(
          values.every((v) => v.every(Number.isFinite)),
          'Nonfinite runtime material image',
        );
        if (variant.indirectMode === 'normal-maps') {
          check(s.normalMaps.reused, 'Sample count rebuilt normal summary');
          check(s.normalMaps.dataReadbacks === reads, 'Sample count read back lighting');
          if (variant.lighting === 'material')
            check(
              s.normalMaps.sourceDispatches === 0 && s.normalMaps.reduceDispatches === 0,
              'Material lighting was baked',
            );
        }
        const valid = mask.map((v, p) => v && g[p * 16 + 3] === 1);
        rows.push({
          seed,
          name: variant.name,
          samples,
          elapsedMs: s.elapsedMs,
          transportGpuMs: s.timings.compute?.totalMs,
          metrics: metrics(values, reference, valid, threshold),
          cache: variant.indirectMode === 'normal-maps' ? s.normalMaps : null,
        });
        if (seed === 0 && (samples === 64 || samples === 1024))
          images.push({
            label: `runtime-${variant.name}-${samples}`,
            dataURL: picture(values, width, s.height),
          });
      }
    }
  return {
    result: 'PASS',
    adapter: a.adapter,
    width,
    preparations,
    rows,
    images,
    notes:
      'Two seeds, raw indirect on stable diffuse primary pixels vs noisy independent1024sample one-bounce reference. No filtered image metrics. Indirect PNG exposure4. Preparation includes CPU histogram/upload, baked source cost and first compile separately in stats; transport source-warm.',
  };
}
