import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { launchTestBrowser } from '../../scripts/browser-session.mjs';
const mdg = process.argv.includes('--mdg');
const file = new URL(
  mdg ? '../../../outputs/dustline-mdg.html' : '../../../outputs/dustline.html',
  import.meta.url,
);
const prefix = mdg ? 'dust-mdg' : 'dust';
test(mdg
  ? '[PORT-S005] offline MDG edition desktop and touch controls'
  : '[CAR-S004] [CAR-S006] [CAR-S007] [CAR-S012] [CAR-S016] [CAR-S018] [CAR-S019] offline desktop and touch controls', async (t) => {
  const session = await launchTestBrowser();
  const browser = session.browser;
  const html = await readFile(file, 'utf8');
  const open = async (p) => {
    if (process.env.MODELER_BROWSER === 'swiftshader') return p.goto(file.href);
    await p.route('https://dustline.test/', (route) =>
      route.fulfill({ contentType: 'text/html', body: html }),
    );
    return p.goto('https://dustline.test/');
  };
  t.after(() => session.close());
  const page = await browser.newPage({ viewport: { width: 1360, height: 800 }, hasTouch: false });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('request', (req) => {
    if (/^http/.test(req.url()) && req.url() !== 'https://dustline.test/') errors.push(req.url());
  });
  if (mdg) {
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const brand = document.querySelector('.brand');
        window.loadingMessage = getComputedStyle(brand, '::after').content;
      });
    });
  }
  await open(page);
  const wait = () =>
    page.waitForFunction(
      () =>
        document.querySelector('main').dataset.ready ||
        document.querySelector('#error').textContent,
    );
  await wait();
  console.log('Ready after', await page.evaluate(() => Math.round(performance.now())), 'ms');
  const photo = (name) => page.screenshot({ path: `/tmp/${prefix}-${name}.png` });
  if (mdg) {
    assert.match(await page.evaluate(() => window.loadingMessage), /Building the circuit/);
    assert.equal(
      await page.evaluate(
        () => getComputedStyle(document.querySelector('.brand'), '::after').content,
      ),
      'none',
    );
  }
  await photo('start');
  assert.equal(await page.locator('#error').textContent(), '');
  const marker = () => page.locator('#waypoint').evaluate((el) => el.style.cssText);
  const chase = await marker();
  await page.click('#camera');
  const high = await marker();
  await page.click('#camera');
  await photo('offset');
  const offset = await marker();
  assert.equal(new Set([chase, high, offset]).size, 3);
  await page.click('#camera');
  assert.equal(await marker(), chase);
  const speed = () => page.locator('#speed').innerText().then(Number);
  await page.keyboard.down('w');
  await page.waitForFunction(() => Number(document.querySelector('#speed').innerText) > 20);
  await page.keyboard.down('d');
  await page.waitForTimeout(500);
  await photo('drive');
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('dialog').isVisible());
  const prev = await speed();
  await page.waitForTimeout(250);
  assert.equal(await speed(), prev);
  await page.click('#resume');
  await page.keyboard.up('w');
  await page.keyboard.up('d');
  await page.click('#camera');
  await photo('camera');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.ok(await page.locator('dialog').isVisible());
  await page.click('#recover');
  await page.waitForFunction(() => Number(document.querySelector('#speed').innerText) === 0);
  assert.equal(await speed(), 0);
  await page.click('#pause');
  await page.click('#restart');
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(
    () => document.querySelector('#toast').textContent.startsWith('Airborne'),
    null,
    { timeout: 60000 },
  );
  await photo('flight');
  await page.waitForFunction(() => document.querySelector('#score').textContent.startsWith('02'));
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('f');
  await page.waitForFunction(() => document.querySelector('#waypoint span').textContent === '48 M');
  assert.ok((await page.locator('#score').textContent()).startsWith('02'));
  await page.keyboard.press('r');
  await page.waitForFunction(() => document.querySelector('#waypoint span').textContent === '32 M');
  assert.equal(await marker(), chase);
  await page.waitForFunction(() => Number(document.querySelector('#speed').innerText) === 0);
  assert.equal(await speed(), 0);
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  phone.on('pageerror', (err) => errors.push(err.message));
  await open(phone);
  await phone.waitForSelector('main[data-ready]');
  await phone.screenshot({ path: `/tmp/${prefix}-phone.png` });
  const client = await phone.context().newCDPSession(phone);
  const touchPoints = [];
  for (const key of ['w', 'a']) {
    const b = await phone.locator(`[data-key=${key}]`).boundingBox();
    touchPoints.push({ x: b.x + b.width / 2, y: b.y + b.height / 2, id: touchPoints.length });
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
  }
  await phone.waitForFunction(() => Number(document.querySelector('#speed').innerText) > 10);
  assert.equal(await phone.locator('.held').count(), 2);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await phone.waitForFunction(() => !document.querySelector('.held'));
  assert.deepEqual(errors, []);
});
