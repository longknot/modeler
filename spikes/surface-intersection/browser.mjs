import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { geometry } from './models.mjs';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1250, height: 940 }, offline: true });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(new URL('./index.html', import.meta.url).href);
  const text = (id) => page.locator(`#${id}`).textContent();
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const img = (id) => page.locator(`#${id}`).evaluate((c) => c.toDataURL());
  const preset = (name) => page.selectOption('#example', name);
  const range = async (id, value) => {
    await page.locator(`#${id}`).evaluate((el, n) => {
      el.value = n;
      el.dispatchEvent(new Event('input'));
    }, value);
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
  };
  assert.match(await text('stats'), /1 curve/);
  const initial = await img('solid');
  const box = await page.locator('#solid').boundingBox();
  await page.mouse.move(box.x + 155, box.y + 120);
  await page.mouse.down();
  await page.mouse.move(box.x + 250, box.y + 135, { steps: 4 });
  await page.mouse.up();
  assert.notEqual(await img('solid'), initial);
  await page.click('#home');
  assert.equal(await img('solid'), initial);
  await page.click('#isolate');
  assert.notEqual(await img('solid'), initial);
  await page.click('#isolate');
  await range('opacity', 30);
  assert.notEqual(await img('solid'), initial);
  await btn('Min. twist').click();
  assert.match(await text('correction'), /-46.05°/);
  await page.click('#axes');
  const before = await img('rider');
  await btn('Play').click();
  await page.waitForFunction(() => Number(document.querySelector('#progress').value) > 0.04);
  await btn('Pause').click();
  assert.notEqual(await img('rider'), before);
  await range('progress', 0.5);
  assert.equal(await text('elapsed'), '2.00 s');
  await preset('Crossed pipes');
  assert.match(await text('stats'), /2 junctions/);
  await page.selectOption('#curve', '2');
  const start = await text('info');
  await page.click('#swap');
  assert.notEqual(await text('info'), start);
  await btn('Tube').click();
  assert.match(await text('code'), /open arc/);
  await preset('Two spheres');
  await range('BX', 1.5);
  assert.match(await text('stats'), /1 touch/);
  assert.ok(await page.isDisabled('#save'));
  await range('BX', 2);
  assert.match(await text('note'), /No intersection/);
  await range('BX', -0.5);
  assert.match(await text('note'), /share a patch/);
  await page.locator('#B button').click();
  assert.ok(await page.isEnabled('#save'));
  await preset('Sphere and torus');
  assert.match(await text('stats'), /2 curves/);
  await preset('Vase and pipe');
  assert.match(await text('stats'), /4 curves/);
  await page.selectOption('#curve', '3');
  await range('steps', 64);
  await range('radius', 0.028);
  await btn('Rivets').click();
  await btn('A normal').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
  const src = await readFile(await dl.path(), 'utf8');
  assert.equal(src, await text('code'));
  assert.match(src, /rule RESULT \* SITES/);
  assert.match(src, /TRAVEL fps 16/);
  assert.ok(geometry(src).positions.length > 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('summary');
  await range('ARZ', 15);
  await range('BY', 0.14);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log(
    'Offline desktop and mobile layouts, playback, orbit, component selection, diagnostics and download passed.',
  );
} finally {
  await browser.close();
}
