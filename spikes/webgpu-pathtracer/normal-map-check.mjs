import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') console.error(message.text());
  });
  await page.goto(`${url}?width=64&timing=off`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  const fixtures = await page.evaluate(async () => {
    const { checkNormalMapFixtures } = await import('./normal-map-fixtures.ts');
    return [await checkNormalMapFixtures(), await checkNormalMapFixtures('bounded')];
  });
  const lifecycle = await page.evaluate(async () =>
    (await import('./normal-map-client.mjs')).checkNormalMaps(),
  );
  assert.equal(
    lifecycle.originalHash,
    '20760095c3ec41e63809ab1ab7793c11d928c0344cf92097d7c0351f02bb14a7',
  );
  const materialPage = await browser.newPage();
  materialPage.setDefaultTimeout(120000);
  materialPage.on('pageerror', (error) => errors.push(error.message));
  await materialPage.goto(`${url}?width=64&timing=off`);
  await materialPage.waitForFunction(
    () => window.spike || document.querySelector('#error').textContent,
  );
  const material = await materialPage.evaluate(async () =>
    (await import('./normal-material-client.mjs')).checkMaterialNormalMaps(),
  );
  console.log(JSON.stringify({ fixtures, lifecycle, material, errors }));
  assert.deepEqual(errors, []);
});
