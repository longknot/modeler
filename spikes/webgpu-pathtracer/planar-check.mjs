import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkPlanar, checkPlanarDisposal } from './planar-client.mjs';
await withBrowser(async ({ browser, url }) => {
  const rows = [];
  const errors = [];
  for (const loops of ['original', 'bounded']) {
    const page = await browser.newPage();
    page.setDefaultTimeout(180000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${url}?width=64&scene=mirrors&timing=off&loops=${loops}`);
    await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
    assert.equal(await page.locator('#error').textContent(), '');
    const fixtures = await page.evaluate(async () => {
      const { checkPlanarFixtures } = await import('/spikes/webgpu-pathtracer/planar-fixtures.ts');
      return await checkPlanarFixtures(window.spike.stats().loopMode);
    });
    rows.push({
      loops,
      fixtures,
      scene: await page.evaluate(checkPlanar),
      disposal: await page.evaluate(checkPlanarDisposal),
    });
    assert.equal(await page.locator('#error').textContent(), '');
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', rows }));
});
