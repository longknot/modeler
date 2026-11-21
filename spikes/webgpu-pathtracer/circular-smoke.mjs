// Fast default/control check. No large fixture matrix or atlas rendering.
import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  let reference;
  const rows = [];
  for (const query of ['', '&bvh=median']) {
    const page = await browser.newPage();
    await page.goto(`${url}?width=64${query}`);
    await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
    assert.equal(await page.locator('#error').textContent(), '');
    const initial = await page.evaluate(() => window.spike.stats());
    assert.equal(initial.bvhStrategy, query ? 'median' : 'sah');
    assert.equal(initial.rasterTeam, 32);
    assert.equal(await page.locator('#raster-team').inputValue(), '32');
    for (const rasterTeam of [32, 8]) {
      const stats = await page.evaluate((settings) => window.spike.render(settings), {
        shadowMode: 'raster-map',
        rasterBatch: 'triangles',
        rasterTeam,
        samples: 1,
        bounces: 1,
        cameraSamples: 4,
        shadowSamples: 1,
        seed: 17,
      });
      const pixels = await page.evaluate(() => window.spike.readRadiance());
      reference ??= pixels;
      assert.deepEqual(pixels, reference, 'Default/reference circular image differs');
      assert.equal(stats.uploads, initial.uploads);
      assert.equal(stats.bvhBuilds, initial.bvhBuilds);
      rows.push({
        builder: stats.bvhStrategy,
        team: rasterTeam,
        work: await page.evaluate(() => window.spike.readMapWork()),
      });
    }
    await page.evaluate(() => window.spike.dispose());
    await page.close();
  }
  console.log(JSON.stringify({ result: 'PASS', rows }));
});
