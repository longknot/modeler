import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('PAGE', e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().startsWith('HEMI DEBUG')) console.log('GPU', m.text());
  });
  await page.goto(`${url}?width=64&timing=off`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  for (const loops of ['original', 'bounded']) {
    const fixture = await page.evaluate(async (loops) => {
      const m = await import('/spikes/webgpu-pathtracer/hemisphere-fixtures.ts');
      return m.checkHemisphereFixtures(loops);
    }, loops);
    assert.equal(fixture.result, 'PASS');
    console.log(loops, JSON.stringify(fixture));
  }
  if (!process.argv.includes('--smoke')) {
    await page.close();
    return;
  }
  const result = await page
    .evaluate(async () => {
      const a = window.spike;
      const start = performance.now();
      const stats = await a.render({
        indirectMode: 'hemisphere-maps',
        hemisphereSize: 8,
        causticMode: 'paths',
        photonGather: 'indexed',
        denoise: false,
        samples: 4,
        bounces: 3,
        gpuTiming: false,
      });
      const image = await a.readRadiance();
      return {
        stats,
        finite: image.every(Number.isFinite),
        nonzero: image.some((x) => x > 0),
        wall: performance.now() - start,
      };
    })
    .catch(async (e) => {
      console.log('DOM ERROR', await page.locator('#error').textContent());
      throw e;
    });
  assert.equal(await page.locator('#error').textContent(), '');
  assert.deepEqual(errors, []);
  assert.ok(result.finite && result.nonzero);
  console.log(JSON.stringify(result));
  await page.screenshot({ path: '/tmp/modeler-hemi-smoke.png' });
});
