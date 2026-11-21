import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkRasterTeams } from './team-client.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  await page.goto(`${url}?width=64`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(
    await page.locator('#raster-team option[value="32"]').count(),
    1,
    'Missing team-size option',
  );
  try {
    console.log(
      JSON.stringify(await page.evaluate(checkRasterTeams, process.argv.includes('--matrix'))),
    );
  } catch (error) {
    throw Error(`${error}\n${await page.locator('#error').textContent()}`);
  }
});
