export async function checkBalls() {
  const { checkBallFixtures } = await import('/spikes/webgpu-pathtracer/ball-fixtures.ts');
  const fixtures = await checkBallFixtures(window.spike.stats().loopMode);
  const api = window.spike;
  const check = (condition, message) => {
    if (!condition) throw Error(message);
  };
  await api.selectScene('ball-mirrors');
  const stats = await api.render({
    shadowMode: 'rays',
    indirectMode: 'paths',
    samples: 4,
    bounces: 3,
    seed: 17,
    gpuTiming: false,
  });
  check(
    stats.balls === 1 && stats.meshTriangles === 16 && stats.triangles === 17,
    'Wrong native scene counts',
  );
  const radiance = await api.readRadiance();
  check(radiance.every(Number.isFinite) && radiance.some((v) => v > 0), 'Invalid BALL image');
  await api.render({ traversal: 'brute-force' });
  check(
    (await api.readRadiance()).every((v, i) => Object.is(v, radiance[i])),
    'BVH differs from brute force',
  );
  for (const patch of [
    { shadowMode: 'raster-map' },
    { shadowMode: 'occlusion-map' },
    { indirectMode: 'surface-probes' },
    { indirectMode: 'bvh-proxies' },
  ]) {
    let rejected = false;
    try {
      await api.render(patch);
    } catch {
      rejected = true;
    }
    check(rejected, 'Unsupported BALL mode accepted');
  }
  check(
    document.querySelector('#shadow-mode option[value="raster-map"]').disabled,
    'Map option enabled',
  );
  check(
    document.querySelector('#indirect-mode option[value="surface-probes"]').disabled,
    'Probe option enabled',
  );
  await api.render({ traversal: 'bvh', indirectMode: 'one-bounce', denoise: true, samples: 2 });
  check((await api.readRadiance(true)).every(Number.isFinite), 'BALL denoise invalid');
  await api.setResolution(128);
  check(
    api.stats().indirectMode === 'one-bounce' && api.stats().denoise && api.stats().balls === 1,
    'Resize reset supported settings',
  );
  await api.setResolution(64);
  await api.selectScene('balls');
  const diffuse = await api.render({ samples: 2, denoise: false });
  check(diffuse.balls === 1 && diffuse.indirectMode === 'paths', 'BALL scene defaults');
  await api.selectScene('boxes');
  check(
    api.stats().balls === 0 &&
      !document.querySelector('#shadow-mode option[value="raster-map"]').disabled,
    'BALL state leaked',
  );
  return { result: 'PASS', fixtures, balls: stats.balls, meshTriangles: stats.meshTriangles };
}
