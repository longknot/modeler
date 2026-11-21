import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkMirrorLifecycle, checkMirrors } from './mirror-client.mjs';
await withBrowser(async ({ browser, url }) => {
  const errors = [];
  const rows = [];
  for (const query of ['', '&loops=bounded&timing=off']) {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.text().startsWith('MIRROR_BASELINES')) console.log(m.text());
    });
    await page.goto(`${url}?width=64${query}`);
    await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
    assert.equal(await page.locator('#error').textContent(), '');
    rows.push(await page.evaluate(checkMirrors));
    await page.evaluate(checkMirrorLifecycle);
    await page.close();
  }
  assert.equal(rows[0].reflectedHash, rows[1].reflectedHash);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', rows }));
});
