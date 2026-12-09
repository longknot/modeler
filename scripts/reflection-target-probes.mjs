import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
  });
  await page.goto(url);
  console.log(
    await page.evaluate(async () => {
      const { runReflectionTargetProbes } = await import(
        '/scripts/reflection-target-probe-client.mjs'
      );
      return runReflectionTargetProbes();
    }),
  );
});
