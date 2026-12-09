import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  console.log(
    await page.evaluate(async () => {
      const { runGlassTargetProbes } = await import('/scripts/glass-targets-probe-client.mjs');
      return runGlassTargetProbes();
    }),
  );
  if (errors.length) throw Error(errors.join('\n'));
  await page.close();
});
