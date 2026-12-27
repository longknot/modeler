import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { cases } from './cases.mjs';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 940 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.context().setOffline(true);
  await page.goto(new URL('index.html', import.meta.url).href);
  const orbit = page.locator('#drawing');
  assert.equal(await page.textContent('#volume'), '99144/575');
  assert.equal(await page.textContent('#count'), '20 triangles');
  assert.equal(await page.locator('#steps button').count(), 7);
  const start = await orbit.innerHTML();
  if (process.argv[2]) await page.screenshot({ path: process.argv[2], fullPage: true });
  await orbit.press('ArrowRight');
  assert.notEqual(await orbit.innerHTML(), start);
  await page.click('#reset');
  assert.equal(await orbit.innerHTML(), start);
  await page.uncheck('#merge');
  assert.equal(await page.textContent('#count'), '88 triangles');
  await page.check('#reverse');
  assert.equal(await page.textContent('#count'), '84 triangles');
  assert.equal(await page.textContent('#volume'), '99144/575');
  await page.check('#merge');
  await page.check('#swap');
  assert.equal(await page.textContent('#count'), '20 triangles');
  await page.locator('#steps button').first().click();
  assert.equal(await page.textContent('#volume'), '216');
  await page.click('#next');
  assert.equal(await page.textContent('#step'), '1 / 6');
  await page.click('#prev');
  assert.equal(await page.textContent('#step'), '0 / 6');
  await page.setViewportSize({ width: 375, height: 812 });
  for (const c of cases) {
    await page.selectOption('#sample', c.name);
    assert.equal(await page.textContent('#step'), '6 / 6');
    if (c.expected !== undefined)
      assert.equal(await page.textContent('#volume'), String(c.expected));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (c === cases[1] && process.argv[3])
      await page.screenshot({ path: process.argv[3], fullPage: true });
  }
  assert.match(await page.textContent('#precision'), /local origin/);
  await page.selectOption('#sample', 'Face contact');
  await page.uncheck('#wire');
  assert.equal(await orbit.textContent(), 'No shared volume');
  await page.check('#wire');
  assert.equal(await orbit.locator('text').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'Offline Chromium passed both layouts, step navigation, orbit, swaps, order, merging, empty and Float32 results.',
  );
} finally {
  await browser.close();
}
