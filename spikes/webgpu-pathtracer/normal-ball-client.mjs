import { loopImageHash } from './loop-client.mjs';
const check = (v, m) => {
  if (!v) throw Error(m);
};
export async function checkBallNormalGuides() {
  const a = window.spike;
  await a.selectScene('ball-mirrors');
  await a.render({
    indirectMode: 'one-bounce',
    shadowMode: 'rays',
    causticMode: 'paths',
    photonGather: 'reference',
    samples: 64,
    bounces: 3,
    lightRadius: 0.5,
    seed: 17,
    denoise: false,
    mirrorView: 'render',
    guidedEstimator: 'additive',
    suppressMirrorChains: false,
  });
  const reference = await loopImageHash(await a.readRadiance());
  const zero = await a.render({ indirectMode: 'normal-guided', guidedBudget: 0 });
  check(
    zero.balls === 1 && zero.normalMaps.clusters === 1 && zero.normalMaps.mappedTriangles === 1,
    'Ball source cluster',
  );
  check((await loopImageHash(await a.readRadiance())) === reference, 'Analytic budget0 reference');
  const stats = await a.render({ guidedBudget: 8 });
  const image = await a.readRadiance();
  check(image.every(Number.isFinite), 'Nonfinite sphere guide');
  check(stats.normalMaps.sourceDispatches === 0, 'Ball guide lighting bake');
  const hash = await loopImageHash(image);
  check(hash !== reference, 'No guided sphere contribution');
  await a.render({});
  check((await loopImageHash(await a.readRadiance())) === hash, 'Sphere guide nondeterministic');
  for (const normalMapStorage of ['dense', 'float', 'rgb8']) {
    const s = await a.render({ normalMapStorage });
    check(s.normalMaps.reused, 'Representation rebuilt sphere histogram');
    check((await a.readRadiance()).every(Number.isFinite), 'Sphere storage radiance');
  }
  const light = await a.render({ lightRadius: 0.7, samples: 8 });
  check(light.normalMaps.reused, 'Light/samples rebuilt sphere histogram');
  const revision = a.stats().revision;
  let rejected = false;
  try {
    await a.render({ guidedEstimator: 'replacement' });
  } catch {
    rejected = true;
  }
  check(
    rejected && a.stats().revision === revision,
    'Sphere planar replacement not rejected atomically',
  );
  check(
    document.querySelector('#guided-estimator option[value="replacement"]').disabled,
    'Replacement option enabled',
  );
  check(
    !document.querySelector('#indirect-mode option[value="normal-guided"]').disabled,
    'Sphere guides UI disabled',
  );
  await a.render({ normalMapSize: 4 });
  check(a.stats().normalMaps.clusters === 1, '4x4 sphere guide');
  return { reference, hash, cacheBytes: zero.normalMaps.persistentBytes };
}
