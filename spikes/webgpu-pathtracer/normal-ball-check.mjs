import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const p = await browser.newPage();
  p.setDefaultTimeout(180000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${url}?width=64&timing=off`);
  await p.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await p.locator('#error').textContent(), '');
  const result = await p.evaluate(async () =>
    (await import('./normal-ball-client.mjs')).checkBallNormalGuides().catch((e) => {
      throw Error(`${e.message}\n${document.querySelector('#error').textContent}`);
    }),
  );
  const fixtures = await p.evaluate(async () => {
    const { checkBallFixtures } = await import('./ball-fixtures.ts');
    return [await checkBallFixtures(), await checkBallFixtures('bounded')];
  });
  console.log(JSON.stringify({ result, fixtures, errors }));
  assert.deepEqual(errors, []);
});
