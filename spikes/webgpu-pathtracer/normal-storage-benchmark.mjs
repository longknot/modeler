// Run alone on a native timestamp-capable GPU. Same baked lighting and camera samples for every format.
const check = (ok, message) => {
  if (!ok) throw Error(message);
};
function compare(a, b, mask = null) {
  let error = 0;
  let power = 0;
  let total = 0;
  let ref = 0;
  let max = 0;
  let count = 0;
  for (let p = 0; p < a.length / 4; p++)
    if (!mask || mask[p])
      for (let j = 0; j < 3; j++) {
        const at = p * 4 + j;
        const d = a[at] - b[at];
        error += d * d;
        power += b[at] * b[at];
        total += a[at];
        ref += b[at];
        max = Math.max(max, Math.abs(d));
        count++;
      }
  return {
    relativeRmse: Math.sqrt(error / Math.max(power, 1e-20)),
    meanRelativeBias: (total - ref) / Math.max(ref, 1e-20),
    maxAbsoluteError: max,
    channels: count,
  };
}
const indirect = (guides, samples) =>
  Array.from({ length: (guides.length / 16) * 4 }, (_, i) =>
    i % 4 === 3 ? 1 : guides[Math.floor(i / 4) * 16 + (i % 4)] / samples,
  );
export async function benchmarkNormalStorage(width = 256, samples = 256, rounds = 6) {
  const a = window.spike;
  const rows = [];
  const quality = [];
  const bakes = [];
  await a.render({
    indirectMode: 'one-bounce',
    causticMode: 'paths',
    photonGather: 'reference',
    samples: 1,
    bounces: 8,
    shadowMode: 'rays',
    gpuTiming: true,
    denoise: true,
  });
  await a.selectScene('tendrils-mirrors');
  await a.setResolution(width);
  for (const size of [4, 8]) {
    console.log(`NORMALMAP storage bake ${size}`);
    const cold = await a.render({
      indirectMode: 'normal-maps',
      normalMapLighting: 'baked',
      normalMapSize: size,
      normalMapStorage: 'dense',
      normalMapExtent: 0.4,
      normalMapAngle: 0.8,
      normalMapSamples: 4,
      causticMode: 'paths',
      photonGather: 'reference',
      seed: 17,
      samples: 1,
      bounces: 8,
      gpuTiming: true,
      denoise: true,
    });
    check(cold.timings.supported && cold.timings.enabled, 'Timestamp feature required');
    bakes.push({ size, cache: cold.normalMaps });
    const dataReadbacks = cold.normalMaps.dataReadbacks;
    await a.render({ samples });
    const reference = await a.readRadiance();
    const referenceGuides = await a.readDenoiseGuides();
    const refIndirect = indirect(referenceGuides, samples);
    const mask = Array.from(
      { length: reference.length / 4 },
      (_, p) => referenceGuides[p * 16 + 3] === 1,
    );
    for (const storage of ['dense', 'float', 'rgb8']) {
      console.log(`NORMALMAP storage quality ${size} ${storage}`);
      await a.render({ normalMapStorage: storage, samples });
      const raw = await a.readRadiance();
      const values = indirect(await a.readDenoiseGuides(), samples);
      quality.push({
        size,
        storage,
        total: compare(raw, reference),
        indirect: compare(values, refIndirect, mask),
      });
      await a.profileNormalMaps('random', 1024);
      await a.profileNormalMaps('coherent', 1024);
    }
    const formats = ['dense', 'float', 'rgb8'];
    for (let round = 0; round < rounds; round++) {
      const order = [...formats.slice(round % 3), ...formats.slice(0, round % 3)];
      for (const storage of order) {
        console.log(`NORMALMAP storage measure ${size} ${round} ${storage}`);
        const converted = await a.render({ normalMapStorage: storage, samples: 1 });
        const result = await a.render({ samples });
        check(
          result.normalMaps.reused && result.normalMaps.storageReused,
          'Transport did not reuse lighting/format',
        );
        check(
          result.normalMaps.dataReadbacks === dataReadbacks,
          'Storage comparison rebaked lighting',
        );
        const random = await a.profileNormalMaps('random');
        const coherent = await a.profileNormalMaps('coherent');
        check(
          random.checksum.every(Number.isFinite) && coherent.checksum.every(Number.isFinite),
          'Invalid profile output',
        );
        rows.push({
          size,
          round,
          storage,
          transportGpuMs: result.timings.compute.totalMs,
          elapsedMs: result.elapsedMs,
          cache: result.normalMaps,
          repackCpuMs: converted.normalMaps.representationCpuMs,
          repackWallMs: converted.normalMaps.representationWallMs,
          random,
          coherent,
        });
      }
    }
  }
  return {
    result: 'PASS',
    adapter: a.adapter,
    width,
    samples,
    rounds,
    bakes,
    quality,
    rows,
    notes:
      'Same canonical bake per grid; no source rebake for format switches. Raw images and indirect guides, no filtered quality comparison. Profile executes 8 varied lookups per invocation; output checksum consumed. Timings exclude profile allocation/compile and format conversion.',
  };
}
