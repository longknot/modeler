import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkDiffuseProxies, checkDiffuseProxyCold } from './diffuse-proxy-client.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}?width=64&timing=off`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  const result = await page.evaluate(checkDiffuseProxies);
  const fixtures = await page.evaluate(async () => {
    const { checkDiffuseProxyFixtures } = await import(
      '/spikes/webgpu-pathtracer/diffuse-proxy-fixtures.ts'
    );
    return [await checkDiffuseProxyFixtures(), await checkDiffuseProxyFixtures('bounded')];
  });
  const cold = await browser.newPage();
  cold.on('pageerror', (e) => errors.push(e.message));
  await cold.goto(`${url}?width=64&timing=off&loops=bounded`);
  await cold.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  const lifecycle = await cold.evaluate(checkDiffuseProxyCold);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result, fixtures, lifecycle }));
});
