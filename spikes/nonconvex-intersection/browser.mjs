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
  await page.uncheck('#edges');
  for (const [id, genera, volume] of [
    ['mixed', '0, 1', '14'],
    ['frames', '1, 1', '12'],
    ['double', '2', '16'],
  ]) {
    await page.selectOption('#case', id);
    assert.equal(await page.textContent('#genus'), genera);
    assert.equal(await page.textContent('#volume'), volume);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
    assert.deepEqual(
      await readFile(await download.path()),
      await readFile(new URL(`${id}.glb`, import.meta.url)),
    );
    if (process.argv[5])
      await page.screenshot({ path: `${process.argv[5]}${id}.png`, fullPage: true });
  }
  await page.selectOption('#case', 'aligned');
  assert.equal(await page.textContent('#genus'), '2');
  assert.equal(await page.textContent('#triangles'), '156');
  assert.equal(await page.textContent('#volume'), '16');
  await page.selectOption('#case', 'oblique');
  assert.equal(await page.textContent('#parts'), '2');
  await page.click('#bar');
  await page.setViewportSize({ width: 375, height: 812 });
  if (process.argv[3]) await page.screenshot({ path: process.argv[3], fullPage: true });
  await page.click('summary');
  assert((await page.textContent('pre')).includes('y 1.25'));
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1180, height: 850 });
  await page.goto(new URL('vase.html', import.meta.url).href);
  await page.waitForSelector('#download[href]');
  assert.equal(await page.textContent('#triangles'), '13,018');
  if (process.argv[4]) await page.screenshot({ path: process.argv[4], fullPage: true });
  const [cut] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
  assert.deepEqual(
    await readFile(await cut.path()),
    await readFile(new URL('vase-cut.glb', import.meta.url)),
  );
  assert.equal(await page.textContent('#segments'), '536');
  assert.equal(await page.textContent('#volume'), '0.381964');
  const startView = await snap();
  await page.click('#front');
  const front = await snap();
  assert.notEqual(front, startView);
  await page.click('#back');
  assert.notEqual(await snap(), front);
  await page.click('#reset');
  assert.equal(await snap(), startView);
  await canvas.press('ArrowRight');
  assert.notEqual(await snap(), startView);
  await page.click('#reset');
  assert.equal(await snap(), startView);
  await page.check('#edges');
  assert.notEqual(await snap(), startView);
  await page.uncheck('#edges');
  for (const [id, count, segments, loops, genus = '0'] of [
    ['horizontal', '9,984', '384', '2'],
    ['upper', '12,096', '384', '2', '1'],
    ['oblique', '15,042', '402', '2'],
    ['cylinder', '996', '370', '4', '0, 0'],
    ['difference', '21,028', '370', '4', '2'],
    ['union', '21,120', '370', '4', '1'],
    ['crossed', '1,260', '394', '3'],
  ]) {
    await page.selectOption('#cut', id);
    assert.equal(await page.textContent('#triangles'), count);
    assert.equal(await page.textContent('#segments'), segments);
    assert.equal(await page.textContent('#loops'), loops);
    assert.equal(await page.textContent('#genus'), genus);
    if (['horizontal', 'upper', 'oblique'].includes(id)) {
      const [center, ring] = await page.locator('#slices').evaluate((c) => {
        const ctx = c.getContext('2d');
        return [
          ctx.getImageData(c.width / 2, c.height / 2, 1, 1).data[3],
          ctx.getImageData(0, c.height / 2, c.width, 1).data.some((x) => x),
        ];
      });
      assert.equal(center, 0);
      assert(ring);
    }
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
    assert.deepEqual(
      await readFile(await download.path()),
      await readFile(new URL(`${id}.glb`, import.meta.url)),
    );
    if (process.argv[5])
      await page.screenshot({ path: `${process.argv[5] + id}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 375, height: 812 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.goto(new URL('nested.html', import.meta.url).href);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1180, height: 850 });
  for (const [id, volume, solids, shells, center] of [
    ['hollow', '152', '1', '2', 0],
    ['island', '160', '2', '3', 255],
    ['nested', '159', '2', '4', 0],
  ]) {
    await page.click(`#${id}`);
    assert.equal(await page.textContent('#volume'), volume);
    assert.equal(await page.textContent('#solids'), solids);
    assert.equal(await page.textContent('#shells'), shells);
    assert.equal(
      await page
        .locator('#slice')
        .evaluate((c) => c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data[3]),
      center,
    );
    if (process.argv[5])
      await page.screenshot({ path: `${process.argv[5]}${id}.png`, fullPage: true });
    for (const name of ['full', 'half']) {
      const [download] = await Promise.all([page.waitForEvent('download'), page.click(`#${name}`)]);
      assert.equal(download.suggestedFilename(), `${id}-${name}.glb`);
      const bytes = await readFile(await download.path());
      assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
      assert.equal(bytes.readUInt32LE(8), bytes.length);
    }
  }
  const sectionStart = await snap();
  await canvas.press('ArrowLeft');
  assert.notEqual(await snap(), sectionStart);
  await page.click('#reset');
  assert.equal(await snap(), sectionStart);
  await page.check('#edges');
  assert.notEqual(await snap(), sectionStart);
  assert.deepEqual(errors, []);
  console.log('Offline rendering, controls, responsive layout and GLB download passed');
} finally {
  await browser.close();
}
