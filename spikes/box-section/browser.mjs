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
  const count = async (n, k) => {
    assert.equal(await page.locator('#section polygon').count(), Math.max(n - 2, 0));
    assert.equal(await page.locator('#section circle').count(), n);
    assert.equal(await page.locator('#section .restored').count(), k);
    assert.equal(await page.locator('#drawing .restored').count(), k);
  };
  await count(8, 4);
  assert.equal(await page.textContent('#equation'), '108 + 108 = 216');
  if (process.argv[2]) await page.screenshot({ path: process.argv[2], fullPage: true });
  const drawing = page.locator('#drawing');
  const start = await drawing.innerHTML();
  await drawing.press('ArrowLeft');
  assert.notEqual(await drawing.innerHTML(), start);
  await page.click('#reset');
  assert.equal(await drawing.innerHTML(), start);
  await page.click('#next');
  await count(12, 6);
  await page.check('#flip');
  await count(6, 0);
  assert.equal(await page.textContent('#equation'), '108 + 108 = 216');
  await page.click('#next');
  assert.equal(await page.isChecked('#flip'), false);
  await count(9, 4);
  assert.match(await page.textContent('#precision'), /individual/);
  await page.click('#prev');
  await page.locator('#slider').press('End');
  await count(0, 0);
  await page.click('#origin');
  await count(12, 6);
  await page.setViewportSize({ width: 375, height: 812 });
  for (const item of cases) {
    await page.selectOption('#sample', item.name);
    assert.equal(
      await page.getAttribute('#status', 'data-ok'),
      String(item.name !== 'Float32 collapse'),
    );
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (item === cases[1] && process.argv[3])
      await page.screenshot({ path: process.argv[3], fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log(
    'Offline Chromium passed desktop and mobile layouts, restored vertices, diagonal toggle, orbit, sliders and Float32 checks.',
  );
} finally {
  await browser.close();
}
