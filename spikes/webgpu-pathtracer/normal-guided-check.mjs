import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
  });
  await page.goto(`${url}?width=64&timing=off`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  const fixtures = await page.evaluate(async () => {
    const { checkGuidedFixtures } = await import('./normal-guided-fixtures.ts');
    return [await checkGuidedFixtures(), await checkGuidedFixtures('bounded')];
  });
  const lifecycle = await page.evaluate(async () =>
    (await import('./normal-guided-client.mjs')).checkGuidedLifecycle(),
  );
  console.log(JSON.stringify({ fixtures, lifecycle }));
  const preview = await page.evaluate(async () => {
    const a = window.spike;
    await a.selectScene('tendrils-mirrors-preview');
    await a.render({
      indirectMode: 'normal-guided',
      causticMode: 'paths',
      photonGather: 'reference',
      shadowMode: 'rays',
      guidedBudget: 0,
      samples: 8,
      bounces: 3,
      denoise: false,
      lightRadius: 0.5,
      batching: true,
    });
    const reference = await a.readRadiance();
    const stats = await a.render({ guidedBudget: 1 });
    const image = await a.readRadiance();
    let added = 0;
    for (let i = 0; i < image.length; i++) if (i % 4 !== 3) added += image[i] - reference[i];
    if (!image.every(Number.isFinite) || added <= 0)
      throw Error('Tendrils planar guide did not contribute');
    return {
      triangles: stats.triangles,
      clusters: stats.normalMaps.clusters,
      added,
      cacheBytes: stats.normalMaps.persistentBytes,
    };
  });
  console.log(JSON.stringify({ fixtures, lifecycle, preview, errors }));
  assert.deepEqual(errors, []);
});
