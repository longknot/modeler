import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.setDefaultTimeout(180000);
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
  });
  await page.goto(`${url}?width=64&timing=off`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  console.log(
    'math',
    await page.evaluate(async () =>
      (await import('./specular-connection-fixtures.ts')).checkSpecularConnectionMath(),
    ),
  );
  console.log(
    'visibility',
    await page.evaluate(async () =>
      (await import('./specular-visibility-fixtures.ts')).checkSpecularVisibility(),
    ),
  );
  console.log(
    await page.evaluate(async () => {
      const app = window.spike;
      await app.selectScene('mirrors');
      await app.render({
        indirectMode: 'normal-guided',
        causticMode: 'paths',
        photonGather: 'reference',
        guidedEstimator: 'replacement',
        guidedBudget: 2,
        samples: 8,
        bounces: 3,
        denoise: false,
        lightRadius: 0.5,
        mirrorView: 'isolated',
        mirrorSource: 'targeted',
      });
      const control = await app.readRadiance();
      await app.render({ guidedEstimator: 'connections' });
      const connected = await app.readRadiance();
      if (control.some((v, i) => v !== connected[i])) throw Error('Planar fast path changed');
      if (!connected.some((v, i) => i % 4 !== 3 && v > 0)) throw Error('Empty planar control');
      await app.selectScene('balls-8');
      await app.render({
        indirectMode: 'normal-guided',
        causticMode: 'paths',
        photonGather: 'reference',
        guidedEstimator: 'connections',
        guidedBudget: 2,
        samples: 2,
        bounces: 3,
        mirrorView: 'render',
      });
      if (!(await app.readRadiance()).every(Number.isFinite)) throw Error('Crowd invalid');
      return 'Planar exact equivalence and eight native BALLs PASS';
    }),
  );
});
