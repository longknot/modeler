import assert from 'node:assert/strict';
import { checkBalls } from './ball-client.mjs';
import { withBrowser } from './browser-harness.mjs';
import { checkMirrors } from './mirror-client.mjs';

await withBrowser(async ({ browser, url }) => {
  const rows = [];
  const errors = [];
  for (const loops of ['original', 'bounded']) {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${url}?width=64&loops=${loops}&timing=off`);
    await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
    assert.equal(await page.locator('#error').textContent(), '');
    // Retains independently recorded triangle-only ray/circular fingerprints.
    if (loops === 'original') await page.evaluate(checkMirrors);
    rows.push(await page.evaluate(checkBalls));
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', rows }));
});
