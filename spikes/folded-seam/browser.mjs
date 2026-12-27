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
  assert.equal(await page.locator('#sample option').count(), cases.length);
  assert.equal(await page.textContent('#position'), 'P = (-1/3, -5/3, 1/3)');
  assert.equal(await page.locator('#comparison em').count(), 1);
  assert.deepEqual(await page.locator('.view small').allTextContents(), ['A → P → B', 'B → P → A']);
  if (process.argv[2]) await page.screenshot({ path: process.argv[2], fullPage: true });
  const svg = page.locator('#drawing');
  const start = await svg.innerHTML();
  await svg.press('ArrowRight');
  assert.notEqual(await svg.innerHTML(), start);
  await page.click('#reset');
  assert.equal(await svg.innerHTML(), start);
  await page.uncheck('#plane');
  assert.notEqual(await svg.innerHTML(), start);
  await page.check('#plane');
  const box = await svg.boundingBox();
  await page.mouse.move(box.x + 175, box.y + 215);
  await page.mouse.down();
  await page.mouse.move(box.x + 202, box.y + 221, { steps: 5 });
  await page.mouse.up();
  assert.notEqual(await svg.innerHTML(), start);
  await page.click('#reset');
  for (const [i, c] of cases.entries()) {
    await page.selectOption('#sample', c.name);
    assert.equal(await page.textContent('#count'), `${c.triangles} triangles`);
    assert.equal(await page.getAttribute('#status', 'data-ok'), String(i < cases.length - 1));
    assert.equal(await page.locator('#locals svg').count(), 2);
    await page.locator('#slider').press('ArrowRight');
    assert.equal(await page.textContent('#value'), '0.25');
    await page.click('#origin');
    assert.equal(await page.textContent('#value'), '0.00');
  }
  await page.click('#next');
  await page.setViewportSize({ width: 375, height: 812 });
  assert.equal(await page.inputValue('#sample'), cases[0].name);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.argv[3]) await page.screenshot({ path: process.argv[3], fullPage: true });
  await page.click('#prev');
  assert.match(await page.textContent('#caption'), /collapse/);
  assert.deepEqual(errors, []);
  console.log(
    'Offline Chromium: seven cases, projection chains, rounding comparison, rejection, orbit, controls and mobile passed.',
  );
} finally {
  await browser.close();
}
