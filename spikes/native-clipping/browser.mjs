import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 875 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(new URL('index.html', import.meta.url).href);
  assert.deepEqual(errors, []);
  assert.equal(await page.locator('#results tr').count(), 16);
  assert.equal(await page.locator('#a path').count(), 4);
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
  await page.click('#detail');
  // Both outputs have three distinct coordinates. The native rings
  // share one intersection, so it occurs twice in the recorded paths.
  assert.equal(await page.locator('#a circle').count(), 3);
  assert.equal(await page.locator('#b circle').count(), 4);
  for (const id of ['a', 'b'])
    assert.equal(
      await page
        .locator(`#${id} circle`)
        .evaluateAll(
          (nodes) =>
            new Set(nodes.map((n) => [n.getAttribute('cx'), n.getAttribute('cy')].join(','))).size,
        ),
      3,
    );
  if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
  await page.focus('#zoom');
  await page.keyboard.press('Home');
  assert.equal(await page.inputValue('#zoom'), '0');
  await page.selectOption('#type', 'clip');
  await page.selectOption('#order', { label: 'Reverse' });
  assert.equal(await page.locator('#results tr').count(), 8);
  await page.setViewportSize({ width: 365, height: 755 });
  await page.locator('summary').first().click();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log(
    'Offline report passed, including junction zoom, keyboard, tables and narrow layout.',
  );
} finally {
  await browser.close();
}
