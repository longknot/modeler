import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1160, height: 840 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.context().setOffline(true);
  await page.goto(new URL('index.html', import.meta.url).href);
  const canvas = page.locator('#result');
  const snap = () => canvas.evaluate((c) => c.toDataURL());
  const first = await snap();
  if (process.argv[2]) await page.screenshot({ path: process.argv[2], fullPage: true });
  await canvas.press('ArrowRight');
  assert.notEqual(await snap(), first);
  await page.click('#reset');
  assert.equal(await snap(), first);
  await page.check('#edges');
  assert.notEqual(await snap(), first);
  const ids = await page.locator('option').evaluateAll((options) => options.map((o) => o.value));
  assert.equal(ids.length, 11);
  for (const id of ids) {
    await page.selectOption('#examples', id);
    const contact = ['mixed', 'point', 'edge'].includes(id);
    assert.equal(await page.isVisible('#marker'), contact);
    if (!contact && id !== 'counterbore') assert(Number(await page.textContent('#area')) > 0);
    for (const op of ['intersect', 'union', 'difference']) {
      await page.click(`#${op}`);
      const empty =
        (op === 'difference' && ['same', 'flipped'].includes(id)) ||
        (op === 'intersect' && ['adjacent', 'attached', 'point', 'edge'].includes(id));
      if (contact && op === 'union') {
        assert.match(await page.textContent('#empty'), /Non-manifold/);
        assert(await page.isVisible('#empty'));
        assert.equal(await page.textContent('#volume'), '—');
        assert.equal(await page.isVisible('#download'), false);
        continue;
      }
      assert.equal(await page.isVisible('#empty'), empty);
      assert.equal(await page.isVisible('#download'), !empty);
      assert.equal(Number(await page.textContent('#volume')) > 0, !empty);
      assert.equal(
        await canvas.evaluate((c) =>
          c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(Boolean),
        ),
        !empty,
      );
      if (empty) continue;
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.click('#download'),
      ]);
      assert.equal(download.suggestedFilename(), `${id}-${op}.glb`);
      const bytes = await readFile(await download.path());
      assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
      assert.equal(bytes.readUInt32LE(8), bytes.length);
    }
  }
  await page.goto(new URL('index.html?view#mixed', import.meta.url).href);
  assert.equal(await page.inputValue('#examples'), 'mixed');
  assert.equal(await page.textContent('#volume'), '52.6667');
  if (process.argv[3]) await page.screenshot({ path: process.argv[3], fullPage: true });
  await page.selectOption('#examples', 'counterbore');
  assert.equal(await page.textContent('#count'), '376');
  assert.equal(await page.textContent('#loops'), '380');
  if (process.argv[4]) await page.screenshot({ path: process.argv[4], fullPage: true });
  await page.setViewportSize({ width: 360, height: 800 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('Offline rendering, rotation, 33 selections, 24 downloads and mobile layout passed');
} finally {
  await browser.close();
}
