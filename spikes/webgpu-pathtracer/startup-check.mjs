import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  for (const file of ['main.ts', 'hemispheres.ts']) {
    const page = await browser.newPage();
    const unhandled = [];
    page.on('pageerror', (error) => unhandled.push(error.message));
    await page.route(`**/${file}*`, (route) => route.abort());
    await page.goto(`${url}?width=64&timing=off`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#error')?.textContent, null, {
      timeout: 5000,
    });
    assert.match(await page.locator('#status').textContent(), /could not start/);
    assert.match(await page.locator('#error').textContent(), /Error|fetch|load/i);
    assert.equal(await page.evaluate(() => !!window.spike), false);
    assert.deepEqual(unhandled, []);
    await page.close();
  }
  console.log('Startup entry/dependency failure reporting PASS');
});
