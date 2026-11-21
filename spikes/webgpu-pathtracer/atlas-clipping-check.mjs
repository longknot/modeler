import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrowser } from './browser-harness.mjs';
const pairs = readFileSync(new URL('./atlas-pairs.wgsl', import.meta.url), 'utf8');
assert.doesNotMatch(pairs, /clipRasterPolygon|clipAtlasSide|intersectTriangle|intersectScene/);
const vertex = readFileSync(new URL('./atlas-clip-draw.wgsl', import.meta.url), 'utf8');
assert.match(vertex, /@builtin\(clip_distances\)/);
assert.doesNotMatch(vertex, /clipRasterPolygon|clipAtlasSide|intersectTriangle|intersectScene/);

// The same browser assertions can be imported by native Chrome/CDP without Node.
await withBrowser(async ({ browser, url }) => {
  const errors = [];
  const run = async (query, method) => {
    const page = await browser.newPage();
    page.setDefaultTimeout(120000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${url}?width=64${query}`);
    await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
    return await page.evaluate(async (method) => {
      const checks = await import('/spikes/webgpu-pathtracer/atlas-clip-client.mjs');
      return await checks[method]();
    }, method);
  };
  const result = await run('', 'checkAtlasHardwareClient');
  const unavailable = await run('&clip=off', 'checkAtlasClipUnavailable');
  const cold = await run('&timing=off', 'checkAtlasClipCold');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', ...result, unavailable, cold }));
});
