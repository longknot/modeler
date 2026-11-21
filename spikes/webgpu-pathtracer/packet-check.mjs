import { withBrowser } from './browser-harness.mjs';
import { checkPacketClient, checkPacketColdClient } from './packet-client.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}?width=64`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  let result;
  try {
    result = await page.evaluate(checkPacketClient);
  } catch (error) {
    throw Error(`${error}\n${await page.locator('#error').textContent()}`);
  }
  if (errors.length) throw Error(errors.join('\n'));
  const untimed = await browser.newPage();
  await untimed.goto(`${url}?width=64&timing=off`);
  await untimed.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  const cold = await untimed.evaluate(checkPacketColdClient);
  console.log(JSON.stringify({ ...result, cold }));
});
