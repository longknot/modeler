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
  const count = async (n) => assert.equal(await page.textContent('#count'), String(n));
  await count(100);
  assert.equal(await page.textContent('#volume'), '112');
  if (process.argv[2]) await page.screenshot({ path: process.argv[2], fullPage: true });
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
  assert.deepEqual(
    await readFile(await file.path()),
    await readFile(new URL('banded.glb', import.meta.url)),
  );
  const drawing = page.locator('#drawing');
  const before = await drawing.innerHTML();
  await drawing.press('ArrowLeft');
  assert.notEqual(await drawing.innerHTML(), before);
  await page.click('#reset');
  assert.equal(await drawing.innerHTML(), before);
  for (const [key, n] of [
    ['a', 20],
    ['b', 12],
    ['clean', 28],
    ['cut', 100],
  ]) {
    await page.click(`[data-mode="${key}"]`);
    await count(n);
  }
  await page.uncheck('#edges');
  assert.notEqual(await drawing.innerHTML(), before);
  await page.check('#edges');
  for (const [value, v] of [
    ['half', '104'],
    ['far', '84'],
    ['taper', '72'],
    ['banded', '112'],
  ]) {
    await page.selectOption('#example', value);
    assert.equal(await page.textContent('#volume'), v);
  }
  await page.selectOption('#example', 'tilted');
  await count(116);
  assert.equal(await page.textContent('#volume'), '108.40642');
  await page.click('[data-mode="clean"]');
  await count(36);
  await page.click('[data-mode="cut"]');
  const [tilted] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
  assert.deepEqual(
    await readFile(await tilted.path()),
    await readFile(new URL('tilted.glb', import.meta.url)),
  );
  await page.setViewportSize({ width: 375, height: 812 });
  if (process.argv[3]) await page.screenshot({ path: process.argv[3], fullPage: true });
  await page.click('summary');
  assert((await page.textContent('#sources')).includes('rx 27 ry 31'));
  await page.selectOption('#example', 'banded');
  assert((await page.textContent('#sources')).includes('LINETO(DIAMOND)'));
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('Offline preview, mesh controls, GLB download and mobile layout passed');
} finally {
  await browser.close();
}
