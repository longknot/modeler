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
  assert.equal(await page.textContent('#step'), '5 / 5');
  assert.equal(await page.textContent('#count'), '36 triangles');
  const volume = await page.textContent('#volume');
  if (process.argv[2]) await page.screenshot({ path: process.argv[2], fullPage: true });
  await page.check('#swap');
  assert.equal(await page.textContent('#step'), '8 / 8');
  assert.equal(await page.textContent('#volume'), volume);
  await page.check('#reverse');
  assert.equal(await page.textContent('#volume'), volume);
  await page.uncheck('#reverse');
  await page.uncheck('#swap');
  for (const [name, n] of [
    ['Opposing tetrahedra', 4],
    ['Pyramid frustum', 6],
    ['Clipped octahedron', 6],
    ['Sixteen-sided prism', 18],
  ]) {
    await page.selectOption('#sample', name);
    assert.equal(await page.locator('#steps button').count(), n + 1);
    assert.equal(await page.textContent('#step'), `${n} / ${n}`);
    assert(!/NaN|undefined/.test(await orbit.innerHTML()));
  }
  assert.equal(await page.textContent('#count'), '60 triangles');
  await page.uncheck('#merge');
  assert.equal(await page.textContent('#count'), '554 triangles');
  await page.check('#merge');
  assert.equal(await page.textContent('#count'), '60 triangles');
  await page.locator('#steps button').first().click();
  assert.equal(await page.textContent('#step'), '0 / 18');
  await page.selectOption('#sample', cases[0].name);
  assert.equal(await page.textContent('#volume'), '99144/575');
  assert.equal(await page.textContent('#count'), '20 triangles');
  assert.equal(await page.locator('#steps button').count(), 7);
  const start = await orbit.innerHTML();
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
  await page.selectOption('#sample', 'Prism and pyramid');
  assert.equal(await page.textContent('#step'), '8 / 8');
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.argv[3]) await page.screenshot({ path: process.argv[3], fullPage: true });
  for (const c of cases) {
    await page.selectOption('#sample', c.name);
    assert.equal(await page.textContent('#step'), '6 / 6');
    if (c.expected !== undefined)
      assert.equal(await page.textContent('#volume'), String(c.expected));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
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
