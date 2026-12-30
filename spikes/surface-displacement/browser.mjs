import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1300, height: 890 } });
  const errors = [];
  page.on('console', (msg) => console.log(msg.text().slice(0, 200)));
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message.slice(0, 200));
  });
  await page.goto(new URL('./displacement.html', import.meta.url).href);
  // Exclude the text overlays, whose labels and timings also change.
  const shot = () =>
    page.locator('#model').screenshot({ style: '.tools,#stats{visibility:hidden}' });

  const verify = async () => {
    assert.deepEqual(errors, []);
    assert.equal(
      await page.locator('#model').evaluate((c) => c.getContext('webgl2').isContextLost()),
      false,
    );
    assert.equal(await page.textContent('#status'), '');
    assert.match(await page.textContent('#stats'), /triangles/);
  };
  await verify();
  await page.screenshot({ path: 'preview.png', fullPage: true });
  for (const name of ['moon', 'island', 'vase', 'tube']) {
    await page.click(`#${name}`);
    await verify();
    const relief = await shot();
    if (process.env.CAPTURES)
      await page.locator('#model').screenshot({
        path: `${process.env.CAPTURES}/${name}.png`,
        style: '.tools,#stats{visibility:hidden}',
      });
    assert.ok(relief.length > 12000);
    await page.click('#base');
    const base = await shot();
    assert.ok(!base.equals(relief), name);
    await page.click('#base');
    await page.selectOption('#filter', 'bilinear');
    await verify();
    await page.selectOption('#mode', 'linear');
    await page.locator('#level').fill('1');
    await page.locator('#amount').fill('0.035');
    await verify();
    assert.match(
      await page.textContent('#code'),
      /amplitude 0.035[\s\S]*subdivision 1[\s\S]*bilinear/,
    );
    console.log(name, await page.textContent('#stats'));
  }
  const box = await page.locator('#model').boundingBox();
  const before = await shot();
  await page.mouse.move(box.x + 155, box.y + 190);
  await page.mouse.down();
  await page.mouse.move(box.x + 270, box.y + 205, { steps: 5 });
  await page.mouse.up();
  assert.ok(!before.equals(await shot()), 'orbit changes the model');
  await page.click('#reset');
  for (const id of ['glb', 'stl']) {
    const [file] = await Promise.all([page.waitForEvent('download'), page.click(`#${id}`)]);
    const data = await readFile(await file.path());
    assert.ok(data.length > 10000);
    if (id === 'glb') assert.equal(data.toString('ascii', 0, 4), 'glTF');
    else assert.equal(data.readUInt32LE(80) * 50 + 84, data.length);
  }
  await page.click('#edges');
  await verify();
  assert.match(await page.textContent('#code'), /Unmatched edges +0/);
  const closed = await shot();
  await page.screenshot({ path: 'edges.png', fullPage: true });
  for (const policy of ['split', 'pin', 'mean', 'planes']) {
    await page.selectOption('#policy', policy);
    await verify();
    const report = await page.textContent('#code');
    assert.match(report, policy === 'split' ? /Unmatched edges +1088/ : /Unmatched edges +0/);
    if (policy !== 'planes') assert.ok(!closed.equals(await shot()), policy);
    if (policy === 'planes') assert.match(report, /Compatible error +0.0000/);
    if (policy === 'split' && process.env.CAPTURES)
      await page.screenshot({ path: `${process.env.CAPTURES}/split.png` });
  }
  await page.click('#base');
  assert.match(await page.textContent('#code'), /Height error +0.0000/);
  await page.click('#base');
  await page.locator('#level').fill('4');
  await page.locator('#amount').fill('-0.04');
  await verify();
  await page.locator('#level').fill('5');
  assert.match(await page.textContent('#failure'), /Folded or collapsed/);
  assert.ok(await page.locator('#failure').isVisible());
  assert.ok(await page.locator('#model').isHidden());
  for (const id of ['glb', 'stl']) assert.ok(await page.locator(`#${id}`).isDisabled());
  await page.locator('#level').fill('4');
  await verify();
  assert.ok(await page.locator('#model').isVisible());
  assert.ok(await page.locator('#failure').isHidden());
  for (const id of ['glb', 'stl']) assert.ok(await page.locator(`#${id}`).isEnabled());
  console.log('[DSP-S010] inward fold detection and export recovery');
  await page.locator('#amount').fill('0.035');
  await page.selectOption('#filter', 'bilinear');
  await verify();
  assert.match(await page.textContent('#stats'), /5,120 triangles/);
  console.log('[DSP-S009] all four join policies, reports and base toggle');
  await page.setViewportSize({ width: 390, height: 850 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.click('#vase');
  assert.ok(await page.locator('#mode').isVisible());
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await verify();
  console.log(
    '[DSP-S004] [DSP-S005] offline preview, controls, exports and mobile width',
    browser.version(),
  );
} finally {
  await browser.close();
}
