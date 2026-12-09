import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkReflectiveTendrils } from './reflective-tendrils-client.mjs';
await withBrowser(async ({ browser, url }) => {
  const rows = [];
  const errors = [];
  for (const loops of ['original', 'bounded']) {
    const page = await browser.newPage();
    page.setDefaultTimeout(180000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${url}?width=64&scene=tendrils-reflective-preview&timing=off&loops=${loops}`);
    await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
    assert.equal(await page.locator('#error').textContent(), '');
    rows.push({ loops, ...(await page.evaluate(checkReflectiveTendrils)) });
    assert.equal(await page.locator('#error').textContent(), '');
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', rows }));
});
