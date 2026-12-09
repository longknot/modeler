import { loopImageHash } from './loop-client.mjs';
const check = (ok, message) => {
  if (!ok) throw Error(message);
};
export async function checkGuidedLifecycle() {
  const a = window.spike;
  check(a.stats().indirectMode === 'paths' && a.stats().guidedBudget === 1, 'Default changed');
  await a.selectScene('mirrors');
  await a.render({
    indirectMode: 'one-bounce',
    causticMode: 'paths',
    photonGather: 'reference',
    shadowMode: 'rays',
    samples: 32,
    bounces: 3,
    lightRadius: 0.5,
    seed: 17,
    gpuTiming: false,
  });
  const reference = await a.readRadiance();
  const baseline = await loopImageHash(reference);
  const cold = await a.render({ indirectMode: 'normal-guided', guidedBudget: 0 });
  check(
    (await loopImageHash(await a.readRadiance())) === baseline,
    'Budget zero differs from one-bounce',
  );
  check(
    cold.normalMaps.clusters > 0 && cold.normalMaps.mappedTriangles === 4,
    'Mirror panels not mapped',
  );
  check(
    cold.normalMaps.sourceDispatches === 0 && cold.normalMaps.dataReadbacks === 0,
    'Guide baked lighting',
  );
  const timings = [];
  for (const budget of [1, 2]) {
    const start = performance.now();
    const stats = await a.render({ guidedBudget: budget });
    const image = await a.readRadiance();
    check(stats.normalMaps.reused, 'Budget rebuilt summary');
    check(image.every(Number.isFinite), 'Nonfinite guide render');
    let added = 0;
    let changed = 0;
    for (let i = 0; i < image.length; i++)
      if (i % 4 !== 3) {
        check(image[i] >= reference[i] - 1e-6, 'Guide removed ordinary transport');
        added += image[i] - reference[i];
        if (image[i] - reference[i] > 1e-6) changed++;
      }
    check(added > 0 && changed > 0, 'No actual guide paths contributed');
    const hash = await loopImageHash(image);
    await a.render({});
    check(
      (await loopImageHash(await a.readRadiance())) === hash,
      'Seeded guide is nondeterministic',
    );
    timings.push({ budget, added, changed, wallMs: performance.now() - start });
  }
  for (const guidedBalance of [0, 0.5, 1]) {
    const s = await a.render({ guidedBalance });
    check(s.normalMaps.reused, 'Balance rebuilt summary');
    check((await a.readRadiance()).every(Number.isFinite), 'Invalid balanced render');
  }
  const balance = document.querySelector('#guided-balance');
  balance.value = '0.5';
  balance.dispatchEvent(new Event('change'));
  await a.idle();
  check(a.stats().guidedBalance === 0.5 && !balance.disabled, 'Balance UI');
  const stats = a.stats();
  for (const patch of [
    { guidedBudget: 3 },
    { guidedBalance: -0.1 },
    { guidedBalance: Number.NaN },
    { shadowMode: 'occlusion-map' },
    { causticMode: 'planar' },
  ]) {
    let rejected = false;
    try {
      await a.render(patch);
    } catch {
      rejected = true;
    }
    check(rejected && a.stats().revision === stats.revision, 'Invalid combination not atomic');
  }
  const hashes = [];
  for (const normalMapStorage of ['dense', 'float', 'rgb8']) {
    const s = await a.render({ normalMapStorage, guidedBudget: 1 });
    check(s.normalMaps.reused, 'Storage rebuilt geometry');
    hashes.push(await loopImageHash(await a.readRadiance()));
  }
  check(
    hashes.every((h) => h === hashes[0]),
    'Storage changes guide geometry or energy',
  );
  const lightEdit = await a.render({ lightRadius: 0.7, samples: 8 });
  check(lightEdit.normalMaps.reused, 'Light/samples rebuilt summary');
  const h = await loopImageHash(await a.readRadiance());
  await a.render({ batching: false });
  check((await loopImageHash(await a.readRadiance())) === h, 'Batching changes guide samples');
  const denoised = await a.render({ denoise: true });
  check(
    denoised.normalMaps.reused && (await a.readRadiance(true)).every(Number.isFinite),
    'Denoise integration',
  );
  for (const patch of [
    { lightRadius: 0, denoise: false },
    { lightRadius: 1, bounces: 1 },
  ]) {
    await a.render({ ...patch, indirectMode: 'normal-guided' });
    const hash = await loopImageHash(await a.readRadiance());
    await a.render({ indirectMode: 'one-bounce' });
    check((await loopImageHash(await a.readRadiance())) === hash, 'Inactive guide fallback');
  }
  await a.render({ indirectMode: 'normal-guided', bounces: 3, guidedBudget: 1 });
  const select = document.querySelector('#guided-budget');
  for (const k of [4, 8]) {
    select.value = String(k);
    select.dispatchEvent(new Event('change'));
    await a.idle();
    check(
      a.stats().guidedBudget === k && a.stats().normalMaps.reused,
      'Larger budget UI/cache reuse',
    );
    check((await a.readRadiance()).every(Number.isFinite), 'Larger budget radiance');
  }
  select.value = '0';
  select.dispatchEvent(new Event('change'));
  await a.idle();
  check(a.stats().guidedBudget === 0 && !select.disabled, 'Budget UI');
  check(
    document.querySelector('#normal-map-angle').disabled &&
      document.querySelector('#normal-map-lighting').disabled,
    'Inactive controls',
  );
  check(document.querySelector('#error').textContent === '', 'App error');
  return {
    baseline,
    timings,
    clusters: cold.normalMaps.clusters,
    cacheBytes: cold.normalMaps.persistentBytes,
  };
}
