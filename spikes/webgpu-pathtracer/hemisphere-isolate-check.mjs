import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  await page.goto(`${url}?width=64&timing=off`);
  await page.waitForFunction(() => window.spike);
  console.log(
    await page.evaluate(async () => {
      const m = await import('./hemisphere-isolate-fixtures.ts');
      return m.checkHemisphereIsolate();
    }),
  );
});
