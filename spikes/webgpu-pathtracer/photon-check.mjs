import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkPhotonDisposal, checkPhotons } from './photon-client.mjs';
await withBrowser(async ({ browser, url }) => {
  const rows = [];
  const errors = [];
  for (const loops of ['original', 'bounded']) {
    const page = await browser.newPage();
    page.setDefaultTimeout(180000);
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${url}?width=64&scene=ball-mirrors&timing=off&loops=${loops}`);
    await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
    assert.equal(await page.locator('#error').textContent(), '');
    const fixtures = await page.evaluate(async () => {
      const { checkPhotonFixtures } = await import('/spikes/webgpu-pathtracer/photon-fixtures.ts');
      return await checkPhotonFixtures(window.spike.stats().loopMode);
    });
    rows.push({
      loops,
      fixtures,
      lifecycle: await page.evaluate(checkPhotons),
      disposal: await page.evaluate(checkPhotonDisposal),
    });
    assert.equal(await page.locator('#error').textContent(), '');
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', rows }));
});
