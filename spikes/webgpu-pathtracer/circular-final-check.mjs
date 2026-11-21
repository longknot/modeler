import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkFinalCircular, checkFinalCircularCold } from './circular-final-client.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  await page.goto(`${url}?width=64&bvh=sah`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  const result = await page.evaluate(checkFinalCircular);
  const cold = await browser.newPage();
  await cold.goto(`${url}?width=64&timing=off`);
  await cold.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  const untimed = await cold.evaluate(checkFinalCircularCold);
  console.log(JSON.stringify({ result, untimed }));
});
