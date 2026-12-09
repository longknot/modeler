import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkTendrilsBall } from './tendrils-ball-client.mjs';
await withBrowser(async ({ browser, url }) => {
  const rows = [];
  const errors = [];
  for (const loops of ['original', 'bounded']) {
    const page = await browser.newPage();
    page.setDefaultTimeout(240000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${url}?width=64&scene=tendrils-ball-preview&timing=off&loops=${loops}`);
    await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
    assert.equal(await page.locator('#error').textContent(), '');
    const fixtures = await page.evaluate(async () => {
      const { checkTendrilsBallFixtures } = await import(
        '/spikes/webgpu-pathtracer/tendrils-ball-fixtures.ts'
      );
      return await checkTendrilsBallFixtures(window.spike.stats().loopMode);
    });
    console.log(`${loops} directed fixtures PASS`);
    rows.push({ loops, fixtures, scene: await page.evaluate(checkTendrilsBall) });
    assert.equal(await page.locator('#error').textContent(), '');
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', rows }));
});
