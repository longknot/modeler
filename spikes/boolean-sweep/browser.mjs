import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { examples } from './fixtures.mjs';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1140, height: 910 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(new URL('index.html', import.meta.url).href);
  assert.deepEqual(errors, []);
  assert.equal(await page.locator('#times tr').count(), examples.length);
  assert.equal(await page.textContent('#points'), '112');
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
  await page.getByText('APC bands', { exact: true }).first().click();
  assert.equal(await page.textContent('#points'), '108');
  const start = await page.textContent('#spanCount');
  await page.focus('#position');
  await page.keyboard.press('End');
  assert.notEqual(await page.textContent('#spanCount'), start);
  await page.locator('#plot').hover();
  assert.notEqual(await page.inputValue('#position'), '1000');
  await page.selectOption('#order', { label: 'Reverse' });
  await page.locator('#times button').filter({ hasText: 'Nested drills' }).click();
  assert.equal(await page.inputValue('#fixture'), 'Nested drills');
  await page.setViewportSize({ width: 365, height: 780 });
  for (const [name] of examples) {
    await page.selectOption('#fixture', name);
    for (const method of ['sequential', 'sweep', 'bands']) {
      await page.click(`button[data-method="${method}"]`);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
    }
    assert(await page.textContent('#source'));
  }
  assert.deepEqual(errors, []);
  console.log(
    'Offline viewer passed: desktop, narrow layout, all 48 method views, table, order, slider and pointer.',
  );
} finally {
  await browser.close();
}
