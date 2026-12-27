import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 840 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.context().setOffline(true);
  await page.goto(new URL('index.html', import.meta.url).href);
  assert.equal(await page.textContent('#volume'), '16');
  assert.equal(await page.textContent('#parts'), '2');
  if (process.argv[2]) await page.screenshot({ path: process.argv[2], fullPage: true });
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
  assert.deepEqual(
    await readFile(await file.path()),
    await readFile(new URL('fork-cut.glb', import.meta.url)),
  );
  const canvas = page.locator('#result');
  const snap = () => canvas.evaluate((c) => c.toDataURL());
  const before = await snap();
  await canvas.press('ArrowLeft');
  assert.notEqual(await snap(), before);
  await page.click('#reset');
  assert.equal(await snap(), before);
  await page.check('#edges');
  assert.notEqual(await snap(), before);
  await page.selectOption('#case', 'base');
  assert.equal(await page.textContent('#volume'), '20');
  assert.equal(await page.textContent('#parts'), '1');
  await page.selectOption('#case', 'fork-fork');
  assert.equal(await page.textContent('#volume'), '36');
  assert.equal(await page.textContent('#parts'), '1');
  await page.selectOption('#case', 'oblique');
  assert.equal(await page.textContent('#parts'), '2');
  await page.click('#bar');
  await page.setViewportSize({ width: 375, height: 812 });
  if (process.argv[3]) await page.screenshot({ path: process.argv[3], fullPage: true });
  await page.click('summary');
  assert((await page.textContent('pre')).includes('y 1.25'));
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('Offline rendering, controls, responsive layout and GLB download passed');
} finally {
  await browser.close();
}
