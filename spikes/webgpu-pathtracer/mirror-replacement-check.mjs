import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.setDefaultTimeout(180000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}?width=64&timing=off`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  const fixtures = await page.evaluate(async () => {
    const { checkMirrorDiagnosticFixtures: f } = await import('./mirror-diagnostic-fixtures.ts');
    const values = [];
    for (const loop of ['original', 'bounded'])
      for (const variant of ['replacement', 'failed', 'unsupported', 'suppressed'])
        values.push(await f(loop, variant));
    return values;
  });
  const result = await page.evaluate(async () =>
    (await import('./mirror-replacement-client.mjs')).checkMirrorReplacement().catch((e) => {
      throw Error(`${e.message}\n${document.querySelector('#error').textContent}`);
    }),
  );
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ fixtures, result, errors }));
});
