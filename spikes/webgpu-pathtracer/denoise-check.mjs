import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (message) => {
    if (message.type() === 'error') console.error(message.text());
  });
  await page.goto(`${url}?width=64&timing=off`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  assert.equal(await page.locator('#denoise').count(), 1, 'Missing diffuse denoise control');
  const fixtures = await page.evaluate(async () => {
    const { checkDenoiseFixtures } = await import('/spikes/webgpu-pathtracer/denoise-fixtures.ts');
    const { checkDenoiseRecords } = await import(
      '/spikes/webgpu-pathtracer/denoise-record-fixtures.ts'
    );
    return { filter: await checkDenoiseFixtures(), records: await checkDenoiseRecords() };
  });
  console.log('Denoise synthetic GPU fixtures PASS');
  const result = await page.evaluate(async () => {
    const { checkDenoise } = await import('/spikes/webgpu-pathtracer/denoise-client.mjs');
    try {
      return await checkDenoise();
    } catch (error) {
      throw Error(`${error}\n${document.querySelector('#error').textContent}`);
    }
  });
  console.log('Denoise original transport matrix PASS');
  await page.evaluate(() => window.spike.dispose());
  await page.close();
  const bounded = await browser.newPage();
  bounded.on('pageerror', (e) => errors.push(e.message));
  await bounded.goto(`${url}?width=64&timing=off&loops=bounded`);
  await bounded.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  const boundedResult = await bounded.evaluate(async () => {
    const api = window.spike;
    const { loopImageHash } = await import('/spikes/webgpu-pathtracer/loop-client.mjs');
    await api.render({ denoise: true, samples: 4, seed: 17, bounces: 3 });
    return {
      hash: await loopImageHash(await api.readRadiance(true)),
      finite: (await api.readRadiance(true)).every(Number.isFinite),
    };
  });
  assert.equal(boundedResult.hash, result.filteredHash);
  assert.equal(boundedResult.finite, true);
  console.log('Denoise bounded transport PASS');
  await bounded.evaluate(() => window.spike.dispose());
  await bounded.close();
  const lifecycle = [];
  for (const dispose of [false, true]) {
    const cold = await browser.newPage();
    cold.on('pageerror', (e) => errors.push(e.message));
    console.log(`Denoise cold ${dispose ? 'disposal' : 'replacement'}`);
    await cold.goto(`${url}?width=64&timing=off&loops=bounded`);
    await cold.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
    lifecycle.push(
      await cold.evaluate(async (dispose) => {
        const { checkDenoiseCold } = await import('/spikes/webgpu-pathtracer/denoise-client.mjs');
        return checkDenoiseCold(dispose);
      }, dispose),
    );
    await cold.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ fixtures, result, boundedResult, lifecycle }));
});
