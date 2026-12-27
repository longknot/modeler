import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { cases } from './cases.mjs';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 840 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.context().setOffline(true);
  await page.goto(new URL('index.html', import.meta.url).href);
  assert.equal(await page.locator('#sample option').count(), cases.length);
  if (process.argv[2]) await page.screenshot({ path: process.argv[2], fullPage: true });
  for (const item of cases) {
    await page.selectOption('#sample', item.name);
    assert.equal(await page.textContent('#status'), '✓ Verified');
    assert.equal(await page.locator('#diagram path').count(), 1 + item.faces);
    assert.equal(await page.locator('#checks li').count(), 4);
    await page.check('#extra');
    await page.locator('#slider').press('ArrowRight');
    assert.equal(await page.textContent('#status'), '✓ Verified');
  }
  await page.click('#next');
  assert.equal(await page.inputValue('#sample'), cases[0].name);
  assert.equal(await page.isChecked('#extra'), false);
  await page.click('[data-step="0"]');
  assert.equal(await page.locator('#diagram path').count(), 1);
  await page.click('[data-step="1"]');
  assert.equal(await page.locator('#diagram path').count(), 3);
  await page.selectOption('#sample', 'Twin windows');
  assert.match(await page.textContent('#exception'), /second pass/);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.click('[data-step="2"]');
  await page.click('#prev');
  assert.equal(await page.inputValue('#sample'), 'Nested loops');
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.argv[3]) await page.screenshot({ path: process.argv[3], fullPage: true });
  assert.deepEqual(errors, []);
  console.log('Offline Chromium desktop and mobile checks passed.');
} finally {
  await browser.close();
}
