import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkUnifiedPhotons } from './unified-photon-client.mjs';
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
    const energy = await page.evaluate(async () => {
      const f = await import('/spikes/webgpu-pathtracer/unified-photon-fixtures.ts');
      return f.checkUnifiedPhotonFixtures(window.spike.stats().loopMode);
    });
    console.log(`${loops} energy PASS`);
    const classes = await page.evaluate(async () => {
      const f = await import('/spikes/webgpu-pathtracer/tendrils-ball-fixtures.ts');
      const rows = [];
      for (const planar of [false, true])
        rows.push(
          await f.checkTendrilsBallFixtures(window.spike.stats().loopMode, {
            unified: true,
            planar,
          }),
        );
      return rows;
    });
    console.log(`${loops} directed classes PASS`);
    rows.push({ loops, energy, classes, browser: await page.evaluate(checkUnifiedPhotons) });
    assert.equal(await page.locator('#error').textContent(), '');
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', rows }));
});
