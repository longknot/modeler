import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { profiles } from './fixtures.mjs';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1140, height: 940 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(new URL('./index.html', import.meta.url).href);
  assert.deepEqual(errors, []);
  assert.equal(await page.textContent('#tests'), '304');
  assert.equal(await page.locator('#times tr').count(), 5);
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
  const select = (key, value) => page.selectOption(`#${key}`, value);
  for (const { name } of profiles()) {
    await select('fixture', name);
    assert.equal(await page.locator('#live tr').count(), 6);
    if (name === 'Diagonal slats')
      assert.match(await page.textContent('#details'), /switches to sweep/);
  }
  await select('fixture', 'Circle 8192');
  await select('direction', 'bandsX');
  await select('count', '4');
  assert.equal(await page.textContent('#tests'), '8,192');
  await page.focus('#position');
  await page.keyboard.press('End');
  assert.equal(await page.textContent('#band'), 'Band 4 / 4');
  await page.locator('canvas').hover({ position: { x: 1, y: 50 } });
  assert.equal(await page.textContent('#band'), 'Band 1 / 4');
  await select('stage', 'classification');
  await select('order', '1');
  assert.equal(await page.locator('#times tr').count(), profiles().length);
  await page.setViewportSize({ width: 365, height: 740 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log(
    'Offline report, fixtures, dense profile, fallback, slider, pointer, benchmark switch and mobile width passed.',
  );
} finally {
  await browser.close();
}
