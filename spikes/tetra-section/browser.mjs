import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { cases } from './cases.mjs';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 910 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.context().setOffline(true);
  await page.goto(new URL('index.html', import.meta.url).href);
  const orbit = page.locator('#drawing');
  assert.equal(await page.textContent('#equation'), '36 + 36 = 72');
  assert.equal(await page.locator('#section polygon').count(), 2);
  const start = await orbit.innerHTML();
  if (process.argv[2]) await page.screenshot({ path: process.argv[2], fullPage: true });
  await orbit.press('ArrowRight');
  assert.notEqual(await orbit.innerHTML(), start);
  await page.click('#reset');
  assert.equal(await orbit.innerHTML(), start);
  await page.locator('#gap').press('Home');
  assert.notEqual(await orbit.innerHTML(), start);
  await page.click('#reset');
  await page.uncheck('#mesh');
  assert.notEqual(await orbit.innerHTML(), start);
  await page.check('#mesh');
  await page.click('#next');
  assert.equal(await page.textContent('#equation'), '63 + 9 = 72');
  await page.click('#prev');
  for (const item of cases) {
    await page.selectOption('#sample', item.name);
    assert.equal(await page.locator('#section polygon').count(), Math.max(0, item.count - 2));
    assert.equal(
      await page.getAttribute('#status', 'data-ok'),
      String(item.name !== 'Float32 collapse'),
    );
    await page.locator('#slider').press('ArrowRight');
    assert.equal(await page.textContent('#value'), '0.25');
    await page.click('#origin');
    assert.equal(await page.textContent('#value'), '0.00');
  }
  assert.match(await page.textContent('#precision'), /nonpositive volume/);
  assert.match(await page.textContent('#precision'), /local origin/);
  await page.setViewportSize({ width: 375, height: 812 });
  for (const item of cases) {
    await page.selectOption('#sample', item.name);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (item === cases[2] && process.argv[3])
      await page.screenshot({ path: process.argv[3], fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log(
    'Offline Chromium passed at desktop and mobile widths, including all presets, equation, cap, orbit, sliders and Float32 rejection.',
  );
} finally {
  await browser.close();
}
