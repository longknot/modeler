import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const p = await browser.newPage();
  p.setDefaultTimeout(600000);
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
  });
  await p.goto(`${url}?width=64&timing=off`);
  await p.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await p.locator('#error').textContent(), '');
  const maths = await p.evaluate(async () =>
    (await import('./specular-connection-fixtures.ts')).checkSpecularConnectionMath(),
  );
  console.log(JSON.stringify({ maths }));
  const result = await p
    .evaluate(async () => {
      const a = window.spike;
      const sum = (data) => data.reduce((v, x, i) => v + (i % 4 === 3 ? 0 : x), 0);
      await a.selectScene('ball-mirrors');
      await a.render({
        indirectMode: 'normal-guided',
        guidedEstimator: 'connections',
        causticMode: 'paths',
        photonGather: 'reference',
        shadowMode: 'rays',
        samples: 1024,
        bounces: 3,
        seed: 17,
        lightRadius: 0.5,
        denoise: false,
        guidedBudget: 1,
        mirrorView: 'isolated',
        mirrorSource: 'targeted',
      });
      const target = await a.readRadiance();
      if (!target.every(Number.isFinite) || sum(target) <= 0)
        throw Error('Sphere connections empty');
      await a.render({ mirrorSource: 'ordinary' });
      if (sum(await a.readRadiance()) !== 0) throw Error('Sphere ordinary not suppressed');
      console.log('Targeted RGB energy', sum(target));
      const referenceEnergies = [];
      for (const seed of [17, 18, 19, 20]) {
        await a.render({ guidedBudget: 0, samples: 1024, seed });
        const reference = await a.readRadiance();
        referenceEnergies.push(sum(reference));
      }
      const referenceEnergy =
        referenceEnergies.reduce((v, x) => v + x, 0) / referenceEnergies.length;
      console.log('Ordinary RGB energies', referenceEnergies);

      const ratio = sum(target) / referenceEnergy;
      console.log('Sphere energy ratio', ratio);
      if (!(ratio > 0.65 && ratio < 1.35)) throw Error(`Sphere energy disagreement ${ratio}`);
      await a.render({ guidedBudget: 1, samples: 8, mirrorView: 'render' });
      const beauty = await a.readRadiance();
      await a.render({ guidedBudget: 0 });
      const zero = await a.readRadiance();
      await a.render({ indirectMode: 'one-bounce' });
      const baseline = await a.readRadiance();
      if (zero.some((v, i) => v !== baseline[i]))
        throw Error('Connection budget0 changed reference');
      if (!beauty.every(Number.isFinite)) throw Error('Sphere beauty invalid');
      return { targetEnergy: sum(target), referenceEnergy, referenceEnergies, ratio };
    })
    .catch(async (e) => {
      throw Error(`${e.message}\n${await p.locator('#error').textContent()}`);
    });
  console.log(JSON.stringify({ result }));
});
