import { loopImageHash } from './loop-client.mjs';
const check = (ok, label) => {
  if (!ok) throw Error(label);
};
const compare = (actual, expected, label) => {
  let error = 0;
  for (let i = 0; i < actual.length; i++)
    if (i % 4 !== 3) error = Math.max(error, Math.abs(actual[i] - expected[i]));
  check(error < 2e-5, `${label}: ${error}`);
};
export async function checkMirrorDiagnosticLifecycle() {
  const a = window.spike;
  check(
    a.stats().mirrorView === 'render' && a.stats().mirrorSource === 'both',
    'Diagnostic defaults',
  );
  await a.selectScene('mirrors');
  await a.render({
    indirectMode: 'one-bounce',
    shadowMode: 'rays',
    causticMode: 'paths',
    photonGather: 'reference',
    samples: 32,
    bounces: 3,
    seed: 17,
    lightRadius: 1,
    denoise: false,
    gpuTiming: false,
  });
  const reference = await a.readRadiance();
  await a.render({ indirectMode: 'normal-guided', guidedBudget: 0 });
  compare(await a.readRadiance(), reference, 'Render budget0 reference');
  const zero = await a.readRadiance();
  await a.render({ guidedBudget: 1 });
  const beauty = await a.readRadiance();
  const baseline = await loopImageHash(beauty);
  const iso = {};
  for (const mirrorSource of ['ordinary', 'targeted', 'both']) {
    const stats = await a.render({ mirrorView: 'isolated', mirrorSource });
    check(
      stats.normalMaps.reused && stats.normalMaps.sourceDispatches === 0,
      'Diagnostic rebuilt/baked summary',
    );
    iso[mirrorSource] = await a.readRadiance();
  }
  compare(
    iso.both,
    iso.ordinary.map((v, i) => v + iso.targeted[i]),
    'Isolated source additivity',
  );
  compare(
    iso.targeted,
    beauty.map((v, i) => v - zero[i]),
    'Isolated targeted energy equals render delta',
  );
  check(
    iso.targeted.some((v, i) => i % 4 !== 3 && v > 0),
    'No targeted isolated energy',
  );
  check(
    iso.ordinary.some((v, i) => i % 4 !== 3 && v > 0),
    'No ordinary isolated energy',
  );
  await a.render({ guidedBudget: 0, mirrorSource: 'ordinary' });
  compare(await a.readRadiance(), iso.ordinary, 'Ordinary energy independent of guide budget');
  await a.render({ guidedBudget: 1, mirrorView: 'frequency', mirrorSource: 'both' });
  const frequency = await a.readRadiance();
  const totals = [0, 0];
  for (let i = 0; i < frequency.length; i++)
    if (i % 4 !== 3) {
      check(frequency[i] >= 0 && frequency[i] <= 1, 'Frequency is not per image sample');
      if (i % 4 === 2) check(frequency[i] === 0, 'Frequency blue channel');
      else totals[i % 4] += frequency[i] * 32;
    }
  check(totals[0] > 0 && totals[1] > 0, 'Missing ordinary/targeted event channels');
  await a.render({ guidedBudget: 0 });
  const freqZero = await a.readRadiance();
  frequency.forEach((v, i) => {
    if (i % 4 === 0) check(v === freqZero[i], 'Guide changed ordinary events');
    if (i % 4 === 1) check(freqZero[i] === 0, 'Budget0 targeted events');
  });
  await a.render({ guidedBudget: 1, mirrorView: 'overlay' });
  compare(
    await a.readRadiance(),
    beauty.map((v, i) => 0.25 * v + 0.75 * frequency[i]),
    'Frequency overlay',
  );
  await a.render({ mirrorView: 'frequency', bounces: 1 });
  check(
    (await a.readRadiance()).every((v, i) => i % 4 === 3 || v === 0),
    'No diffuse-scattered path at B1',
  );
  const stats = a.stats();
  for (const patch of [{ mirrorView: 'bad' }, { mirrorSource: 'bad' }, { denoise: true }]) {
    let rejected = false;
    try {
      await a.render(patch);
    } catch {
      rejected = true;
    }
    check(
      rejected && a.stats().revision === stats.revision,
      'Invalid diagnostic settings not atomic',
    );
  }
  await a.render({ bounces: 3, mirrorView: 'render', mirrorSource: 'both' });
  check(
    (await loopImageHash(await a.readRadiance())) === baseline,
    'Leaving diagnostics changed default image',
  );
  await a.render({ denoise: true });
  const view = document.querySelector('#mirror-view');
  view.value = 'frequency';
  view.dispatchEvent(new Event('change'));
  await a.idle();
  check(
    a.stats().mirrorView === 'frequency' &&
      !a.stats().denoise &&
      document.querySelector('#denoise').disabled,
    'Diagnostic view UI/denoise',
  );
  const source = document.querySelector('#mirror-source');
  source.value = 'targeted';
  source.dispatchEvent(new Event('change'));
  await a.idle();
  check(a.stats().mirrorSource === 'targeted' && !source.disabled, 'Diagnostic source UI');
  await a.render({ indirectMode: 'one-bounce' });
  compare(await a.readRadiance(), reference, 'Diagnostics ignored in other modes');
  check(document.querySelector('#error').textContent === '', 'App diagnostic error');
  return {
    baseline,
    ordinaryHits: totals[0],
    targetedSamples: totals[1],
    cacheBytes: a.stats().normalMaps.persistentBytes,
  };
}
