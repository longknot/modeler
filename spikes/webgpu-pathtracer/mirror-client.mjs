export async function checkMirrors() {
  const { loopImageHash } = await import('/spikes/webgpu-pathtracer/loop-client.mjs');
  const api = window.spike;
  const check = (ok, message) => {
    if (!ok) throw Error(message);
  };
  const hashes = [];
  for (const shadowMode of ['rays', 'raster-map']) {
    await api.render({
      shadowMode,
      samples: 4,
      bounces: 3,
      seed: 17,
      cameraSamples: 4,
      shadowSamples: 2,
      gpuTiming: false,
    });
    hashes.push(await loopImageHash(await api.readRadiance()));
  }
  console.log('MIRROR_BASELINES', JSON.stringify(hashes));
  check(
    hashes[0] === '20760095c3ec41e63809ab1ab7793c11d928c0344cf92097d7c0351f02bb14a7',
    'Original ray image changed',
  );
  check(
    hashes[1] === 'efa47708bb317819f626dd07f3ffbbdabc33b57c0d94a0532777695de9255e48',
    'Original circular image changed',
  );
  await api.selectScene('mirrors');
  const initial = api.stats();
  check(initial.mirrorTriangles === 4 && initial.triangles === 32, 'Wrong mirror geometry');
  check(document.querySelector('#scene').value === 'mirrors', 'Mirror scene selector');
  const rays = await api.render({ shadowMode: 'rays', samples: 8, bounces: 3 });
  const reflected = await api.readRadiance();
  check(
    reflected.every(Number.isFinite) && reflected.some((v, i) => i % 4 !== 3 && v > 0),
    'Invalid mirror image',
  );
  await api.render({ batching: false });
  check(
    (await loopImageHash(await api.readRadiance())) === (await loopImageHash(reflected)),
    'Mirror batching changed image',
  );
  await api.render({ batching: true, traversal: 'brute-force' });
  check(
    (await loopImageHash(await api.readRadiance())) === (await loopImageHash(reflected)),
    'Mirror BVH/brute differs',
  );
  await api.render({ traversal: 'bvh', bounces: 1 });
  const direct = await api.readRadiance();
  let mirrorPixels = 0;
  for (let i = 0; i < direct.length; i += 4)
    if (
      direct[i] === 0 &&
      direct[i + 1] === 0 &&
      direct[i + 2] === 0 &&
      reflected[i] + reflected[i + 1] + reflected[i + 2] > 0
    )
      mirrorPixels++;
  check(mirrorPixels > 50, 'Missing reflected scene coverage');
  const maps = [];
  for (const shadowMode of ['occlusion-map', 'raster-map']) {
    const prepared = await api.render({
      shadowMode,
      bounces: 3,
      samples: 2,
      cameraSamples: 1,
      shadowSamples: 1,
    });
    const picture = await api.readRadiance();
    check(picture.every(Number.isFinite), 'Invalid cached mirror image');
    await api.render({ bounces: 1 });
    const primary = await api.readRadiance();
    let zeroMirrorMaps = 0;
    for (let pixel = 0; pixel < primary.length / 4 && zeroMirrorMaps < 3; pixel++) {
      const at = pixel * 4;
      if (
        primary[at] + primary[at + 1] + primary[at + 2] === 0 &&
        picture[at] + picture[at + 1] + picture[at + 2] > 0
      ) {
        const map = await api.readOcclusionMap(pixel % 64, Math.floor(pixel / 64));
        if (!map.valid) {
          check(
            map.radiance.every((v) => v === 0) && map.candidates === 0,
            'Mirror received cached diffuse light',
          );
          zeroMirrorMaps++;
        }
      }
    }
    check(zeroMirrorMaps === 3, 'Missing mirror receiver guards');
    const reused = await api.render({ samples: 4, bounces: 8 });
    check(
      reused.mapPreparation.reused && reused.mapBuilds === prepared.mapBuilds,
      'Mirror cache not reused',
    );
    check(
      reused.uploads === rays.uploads && reused.bvhBuilds === rays.bvhBuilds,
      'Mirror resources rebuilt',
    );
    maps.push({ shadowMode, builds: reused.mapBuilds, zeroMirrorMaps });
  }
  const beforeOrbit = api.stats();
  api.orbit(0.1, -0.1);
  await api.idle();
  check(
    api.stats().uploads === beforeOrbit.uploads && api.stats().bvhBuilds === beforeOrbit.bvhBuilds,
    'Orbit rebuilt mirrors',
  );
  await api.selectScene('boxes');
  check(
    api.stats().mirrorTriangles === 0 && api.stats().triangles === 28,
    'Mirror tags leaked across scene switch',
  );
  await api.render({ shadowMode: 'rays', samples: 4, bounces: 3, seed: 17 });
  check(
    (await loopImageHash(await api.readRadiance())) === hashes[0],
    'Scene round trip changed diffuse image',
  );
  const { checkMirrorFixtures } = await import('/spikes/webgpu-pathtracer/mirror-fixtures.ts');
  const fixtures = await checkMirrorFixtures(api.stats().loopMode);
  return {
    result: 'PASS',
    mirrorPixels,
    hashes,
    maps,
    fixtures,
    reflectedHash: await loopImageHash(reflected),
  };
}

export async function checkMirrorLifecycle() {
  const api = window.spike;
  await api.selectScene('mirrors');
  const initial = await api.render({ shadowMode: 'rays', samples: 2, bounces: 8 });
  const pending = api.render({ samples: 512 });
  const replaced = api.render({ samples: 2, bounces: 3 });
  await Promise.all([pending, replaced]);
  const stats = api.stats();
  if (stats.completedSamples !== 2 || stats.bounces !== 3 || stats.uploads !== initial.uploads)
    throw Error('Mirror replacement did not settle correctly');
  const disposed = api.render({ samples: 512, bounces: 8 });
  api.dispose();
  let stopped = false;
  try {
    await disposed;
  } catch {
    stopped = true;
  }
  if (!stopped || api.stats().available) throw Error('Mirror disposal did not stop refinement');
  return { result: 'PASS', timestamps: stats.timings.supported };
}
