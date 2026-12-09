import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}?width=64&timing=off`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  const fixtures = await page.evaluate(async () => {
    const { checkMirrorDiagnosticFixtures } = await import('./mirror-diagnostic-fixtures.ts');
    return [await checkMirrorDiagnosticFixtures(), await checkMirrorDiagnosticFixtures('bounded')];
  });
  console.log(JSON.stringify({ fixtures }));
  const lifecycle = await page.evaluate(async () =>
    (await import('./mirror-diagnostic-client.mjs')).checkMirrorDiagnosticLifecycle(),
  );
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ fixtures, lifecycle, errors }));
});
