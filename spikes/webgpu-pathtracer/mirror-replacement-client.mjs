import { loopImageHash } from './loop-client.mjs';
const check = (v, m) => {
  if (!v) throw Error(m);
};
const sum = (a) => a.reduce((s, v, i) => s + (i % 4 === 3 ? 0 : v), 0);
export async function checkMirrorReplacement() {
  const a = window.spike;
  await a.selectScene('mirrors');
  await a.render({
    indirectMode: 'normal-guided',
    shadowMode: 'rays',
    causticMode: 'paths',
    photonGather: 'reference',
    samples: 128,
    bounces: 3,
    seed: 17,
    lightRadius: 0.5,
    denoise: false,
    guidedBudget: 0,
    guidedEstimator: 'additive',
    mirrorView: 'render',
    mirrorSource: 'both',
  });
  const zero = await loopImageHash(await a.readRadiance());
  const covered = await a.render({ guidedEstimator: 'replacement' });
  check(covered.normalMaps.replacementPlanes === 2, 'Planar coverage table');
  check((await loopImageHash(await a.readRadiance())) === zero, 'Budget0 suppression');
  await a.render({ guidedBudget: 1, mirrorView: 'isolated', mirrorSource: 'ordinary' });
  check(sum(await a.readRadiance()) === 0, 'Covered ordinary light not suppressed');
  await a.render({ mirrorSource: 'targeted' });
  const target = await a.readRadiance();
  check(sum(target) > 0, 'No replacement estimate');
  const image = await loopImageHash(target);
  const budget = await a.render({ guidedBudget: 4 });
  const more = await a.readRadiance();
  check(budget.normalMaps.reused, 'Budget rebuilt geometry');
  check((await loopImageHash(more)) !== image, 'Replacement budget did not add proposals');
  await a.render({ guidedBudget: 1, mirrorView: 'frequency', mirrorSource: 'both' });
  const freq = await a.readRadiance();
  check(
    freq.every((v, i) => i % 4 === 3 || (v >= 0 && v <= 1)),
    'Replacement sample frequency range',
  );
  check(
    freq.every((v, i) => i % 4 !== 0 || v === 0),
    'Suppressed ordinary events still recorded',
  );
  await a.render({ mirrorView: 'render', guidedBudget: 0 });
  check(
    (await loopImageHash(await a.readRadiance())) === zero,
    'Suppression persisted across diagnostics',
  );
  // Existing virtual-light integrator provides an independent all-groups reference.
  await a.render({
    indirectMode: 'one-bounce',
    causticMode: 'planar-only',
    planarSamples: 16,
    samples: 128,
  });
  const reference = await a.readRadiance();
  const ratio = sum(more) / sum(reference);
  check(Math.abs(ratio - 1) < 0.05, `Replacement energy/reference ratio ${ratio}`);
  await a.render({
    causticMode: 'paths',
    photonGather: 'reference',
    indirectMode: 'normal-guided',
    guidedEstimator: 'replacement',
    guidedBudget: 1,
    mirrorView: 'isolated',
    mirrorSource: 'targeted',
    lightRadius: 0,
  });
  check(sum(await a.readRadiance()) === 0, 'Point-light replacement');
  const before = a.stats().revision;
  let invalid = false;
  try {
    await a.render({ suppressMirrorChains: 1 });
  } catch {
    invalid = true;
  }
  check(invalid && a.stats().revision === before, 'Suppression validation');
  const suppression = document.querySelector('#suppress-mirror-chains');
  suppression.checked = true;
  suppression.dispatchEvent(new Event('change'));
  await a.idle();
  check(
    a.stats().suppressMirrorChains && !suppression.disabled && a.stats().normalMaps.reused,
    'Suppression UI/cache',
  );
  suppression.checked = false;
  suppression.dispatchEvent(new Event('change'));
  await a.idle();
  const select = document.querySelector('#guided-estimator');
  select.value = 'additive';
  select.dispatchEvent(new Event('change'));
  await a.idle();
  check(
    a.stats().guidedEstimator === 'additive' && !document.querySelector('#guided-balance').disabled,
    'Strategy UI',
  );
  check(document.querySelector('#error').textContent === '', 'Replacement app error');
  return {
    ratio,
    referenceEnergy: sum(reference),
    replacement1: sum(target),
    replacement4: sum(more),
  };
}
