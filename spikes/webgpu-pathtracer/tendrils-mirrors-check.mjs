import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkTendrilsMirrors } from './tendrils-mirrors-client.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}?width=64&timing=off`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  const result = await page.evaluate(checkTendrilsMirrors);
  await page.evaluate(() => window.spike.dispose());
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(result));
});
