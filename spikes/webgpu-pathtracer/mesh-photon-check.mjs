import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkMeshPhotonDisposal, checkMeshPhotons } from './mesh-photon-client.mjs';
await withBrowser(async ({ browser, url }) => {
  const rows = [];
  const errors = [];
  for (const loops of ['original', 'bounded']) {
    const page = await browser.newPage();
    page.setDefaultTimeout(180000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${url}?width=64&scene=mirrors&loops=${loops}&timing=off`);
    await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
    assert.equal(await page.locator('#error').textContent(), '');
    if (process.argv.includes('--disposal-only')) {
      rows.push({ loops, disposal: await page.evaluate(checkMeshPhotonDisposal) });
      await page.close();
      continue;
    }
    const fixtures = await page.evaluate(async () => {
      const f = await import('/spikes/webgpu-pathtracer/mesh-photon-fixtures.ts');
      return f.checkMeshPhotonFixtures(window.spike.stats().loopMode);
    });
    console.log(`${loops} directed fixtures PASS`);
    rows.push({
      loops,
      fixtures,
      browser: await page.evaluate(checkMeshPhotons),
      disposal: await page.evaluate(checkMeshPhotonDisposal),
    });
    assert.equal(await page.locator('#error').textContent(), '');
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', rows }));
});
