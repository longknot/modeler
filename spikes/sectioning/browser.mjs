import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { compile } from './models.mjs';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1250, height: 940 }, offline: true });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(new URL('index.html', import.meta.url).href);
  const text = (id) => page.locator(`#${id}`).textContent();
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const img = (id) => page.locator(`#${id}`).evaluate((c) => c.toDataURL());
  const preset = (name) => page.selectOption('#model', name);
  const range = async (id, value) => {
    await page.locator(`#${id}`).evaluate((el, n) => {
      el.value = n;
      el.dispatchEvent(new Event('input'));
    }, value);
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
  };
  assert.equal(await page.locator('#levels button').count(), 7);
  assert.match(await text('planStats'), /2 outer/);
  await btn('Section 1').click();
  assert.match(await text('planStats'), /1 outer/);
  await btn('Section 4').click();
  const cross = await img('plan');
  await page.click('#axes');
  assert.notEqual(await img('plan'), cross);
  await range('count', 17);
  assert.equal(await text('total'), '34 sites');
  const before = await img('solid');
  const box = await page.locator('#solid').boundingBox();
  await page.mouse.move(box.x + 155, box.y + 120);
  await page.mouse.down();
  await page.mouse.move(box.x + 260, box.y + 145, { steps: 5 });
  await page.mouse.up();
  assert.notEqual(await img('solid'), before);
  await btn('Reset view').click();
  assert.equal(await img('solid'), before);
  await btn('Model').click();
  assert.notEqual(await img('solid'), before);
  await btn('Horizontal').click();
  assert.match(await text('planStats'), /1 hole/);
  await btn('Vertical').click();
  assert.match(await text('planStats'), /2 outer/);
  await range('levelsCount', 1);
  await range('offset', 1.1);
  assert.ok(await page.isDisabled('#save'));
  assert.match(await text('empty'), /No enclosed region/);
  await preset('Terrain');
  await range('levelsCount', 1);
  await range('offset', -1);
  assert.match(await text('empty'), /coincides/);
  assert.ok(await page.isDisabled('#save'));
  await preset('Lathe vase');
  assert.match(await text('planStats'), /1 hole/);
  await preset('Ship hull');
  await btn('Ribs').click();
  await range('levelsCount', 11);
  await range('gap', 8);
  await range('thickness', 0.06);
  assert.equal(await page.locator('#levels button').count(), 11);
  assert.equal(await text('solidEmpty'), '');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
  const src = await readFile(await dl.path(), 'utf8');
  assert.equal(src, await text('code'));
  assert.equal(src.match(/rule RIB\d+/g).length, 11);
  assert.ok(compile(src).length > 0);
  assert.ok(compile(src.replace('// MARKERS', 'MARKERS')).length > compile(src).length);
  await page.setViewportSize({ width: 390, height: 844 });
  await preset('Linked rings');
  await range('yaw', 70);
  await range('tilt', 64);
  await range('levelsCount', 15);
  await btn('Section 12').click();
  assert.equal(await text('sliceTitle'), 'Section 12 / 15');
  await page.click('summary');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await preset('Sphere');
  assert.match(await text('planStats'), /3.121 area/);
  assert.deepEqual(errors, []);
  console.log(
    'Offline Chromium interaction, orbit, diagnostics, rib download and mobile layout passed.',
  );
} finally {
  await browser.close();
}
