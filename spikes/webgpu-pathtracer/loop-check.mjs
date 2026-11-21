import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
import { checkBoundedLoopFixtures } from './loop-client.mjs';
import { checkPacketColdClient } from './packet-client.mjs';

const quick = process.argv.includes('--quick');

await withBrowser(async ({ browser, url }) => {
  const errors = [];
  const open = async (query) => {
    const page = await browser.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${url}?width=64${query}`);
    await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
    assert.equal(await page.locator('#error').textContent(), '');
    return page;
  };
  const collect = async (focused) => {
    const { collectLoopImages } = await import('/spikes/webgpu-pathtracer/loop-client.mjs');
    return await collectLoopImages(focused);
  };
  const original = await open('');
  const reference = await original.evaluate(collect, quick);
  const bounded = await open('&loops=bounded');
  const boundedResult = await bounded.evaluate(collect, quick);
  assert.deepEqual(boundedResult.rows, reference.rows, 'Loop variants changed images/masks');
  const fixtures = quick ? null : await bounded.evaluate(checkBoundedLoopFixtures);
  let lifecycle = null;
  let canceled = null;
  if (!quick) {
    const cold = await open('&loops=bounded&timing=off');
    lifecycle = await cold.evaluate(checkPacketColdClient);
    const cancel = await open('&loops=bounded');
    canceled = await cancel.evaluate(async () => {
      const { checkPacketClient } = await import('/spikes/webgpu-pathtracer/packet-client.mjs');
      return await checkPacketClient();
    });
  }
  const invalid = await browser.newPage();
  await invalid.goto(`${url}?width=64&loops=invalid`);
  await invalid.waitForFunction(() => document.querySelector('#error').textContent);
  assert.match(await invalid.locator('#error').textContent(), /Traversal loops/);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      result: 'PASS',
      quick,
      reference,
      bounded: boundedResult,
      fixtures,
      lifecycle,
      canceled,
    }),
  );
});
