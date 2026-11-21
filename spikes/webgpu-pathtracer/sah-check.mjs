import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkSahFixtures } from './sah-client.mjs';
await withBrowser(async ({ browser, url }) => {
  const errors = [];
  const run = async (strategy) => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${url}?width=64&bvh=${strategy}`);
    await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
    assert.equal(await page.locator('#error').textContent(), '');
    const rows = await page.evaluate(async () => {
      const { collectBvhImages } = await import('/spikes/webgpu-pathtracer/sah-client.mjs');
      return await collectBvhImages();
    });
    return { page, rows };
  };
  const reference = await run('median');
  const sah = await run('sah');
  assert.deepEqual(sah.rows, reference.rows, 'SAH changed primary map images or masks');
  const fixtures = await sah.page.evaluate(checkSahFixtures, process.argv.includes('--matrix'));
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', images: sah.rows.length, fixtures }));
});
