// Focused preset checks; no transport matrix or atlas work.
export async function checkTendrilsMirrors() {
  const api = window.spike;
  const { loopImageHash } = await import('/spikes/webgpu-pathtracer/loop-client.mjs');
  const check = (ok, message) => {
    if (!ok) throw Error(message);
  };
  await api.render({ shadowMode: 'rays', samples: 2, bounces: 3, seed: 17, gpuTiming: false });
  await api.selectScene('tendrils-mirrors');
  await api.idle();
  const initial = api.stats();
  check(
    initial.triangles === 455052 && initial.mirrorTriangles === 4,
    'Wrong tendrils mirror geometry',
  );
  const pixels = await api.readRadiance();
  check(
    pixels.every(Number.isFinite) && pixels.some((n, i) => i % 4 !== 3 && n > 0),
    'Invalid tendrils mirror image',
  );
  const hash = await loopImageHash(pixels);
  api.orbit(0.04, 0.02);
  await api.idle();
  check((await loopImageHash(await api.readRadiance())) !== hash, 'Camera orbit had no effect');
  api.reset();
  await api.idle();
  check((await loopImageHash(await api.readRadiance())) === hash, 'Reset lost preset camera');
  await api.setResolution(65);
  await api.idle();
  check(
    api.stats().width === 65 && (await api.readRadiance()).every(Number.isFinite),
    'Odd resize failed',
  );
  await api.setResolution(64);
  await api.idle();
  check((await loopImageHash(await api.readRadiance())) === hash, 'Resize reapplied camera offset');
  check(
    api.stats().uploads === initial.uploads && api.stats().bvhBuilds === initial.bvhBuilds,
    'Camera/resize rebuilt geometry',
  );
  const { SCENES } = await import('/spikes/webgpu-pathtracer/scenes.ts');
  check(
    SCENES['tendrils-mirrors'].source === SCENES.tendrils.source,
    'Tendrils source duplicated or altered',
  );
  await api.selectScene('mirrors');
  await api.render({ samples: 8 });
  const oldHash = await loopImageHash(await api.readRadiance());
  check(
    oldHash === '3f7f1661400bda9a1e0578eb05ce122752fe84dec10234977c4d92beff44e59f',
    'Original mirror scene changed',
  );
  await api.selectScene('boxes');
  await api.idle();
  check(api.stats().triangles === 28 && api.stats().mirrorTriangles === 0, 'Mirror tags leaked');
  return {
    result: 'PASS',
    triangles: initial.triangles,
    mirrorTriangles: initial.mirrorTriangles,
    hash,
    oldHash,
  };
}
