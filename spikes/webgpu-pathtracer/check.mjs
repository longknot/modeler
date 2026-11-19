import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// Reuse the wrapper's installed browser tooling; do not add a library dependency.
const { chromium } = await import(
  new URL('../../../webapp/node_modules/playwright/index.mjs', import.meta.url).href
);
const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL('../../', import.meta.url)),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false },
});
let browser;
try {
  await server.listen();
  const address = server.httpServer.address();
  assert.ok(address && typeof address !== 'string');
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    headless: true,
    args: [
      '--no-sandbox',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--enable-unsafe-webgpu',
      '--use-vulkan=swiftshader',
      '--enable-features=Vulkan',
      '--disable-vulkan-surface',
    ],
  });
  const page = await browser.newPage({ viewport: { width: 1000, height: 1100 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${address.port}/spikes/webgpu-pathtracer/?width=128`);
  await page.waitForFunction(
    () => window.spike || document.querySelector('#error').textContent,
    undefined,
    { timeout: 90000 },
  );
  assert.equal(await page.locator('#error').textContent(), '', 'real WebGPU must initialize');
  const render = (options) => page.evaluate((settings) => window.spike.render(settings), options);
  const read = () => page.evaluate(() => window.spike.readRadiance());
  const energy = (data) => data.reduce((sum, value, i) => sum + (i % 4 === 3 ? 0 : value), 0);
  const difference = (a, b) =>
    a.reduce((max, value, i) => Math.max(max, Math.abs(value - b[i])), 0);

  const directStats = await render({
    samples: 16,
    bounces: 1,
    shadows: true,
    seed: 7,
    lightRadius: 0,
  });
  const direct = await read();
  assert.equal(directStats.triangles, 28, 'the existing DSL produces the triangle scene');
  assert.equal(directStats.completedSamples, 16, 'bounded sample budget completes');
  assert.ok(
    direct.every((value) => Number.isFinite(value) && value >= 0),
    'finite linear radiance',
  );
  assert.ok(energy(direct) > 100, 'the image is illuminated');

  await render({ samples: 16, bounces: 1, shadows: false });
  const unshadowed = await read();
  assert.ok(energy(unshadowed) > energy(direct) * 1.02, 'occluders cast measurable shadows');

  const indirectStats = await render({ samples: 16, bounces: 3, shadows: true });
  const indirect = await read();
  assert.ok(energy(indirect) > energy(direct) * 1.005, 'secondary diffuse paths add illumination');
  assert.ok(difference(direct, indirect) > 0.02, 'bounce control changes the image');
  await render({ samples: 16 });
  const repeated = await read();
  assert.ok(difference(repeated, indirect) <= 1e-6, 'fixed-seed results reproduce after restart');

  const before = await page.evaluate(() => window.spike.stats());
  await page.evaluate(async () => {
    window.spike.orbit(0.15, -0.08);
    await window.spike.idle();
  });
  const orbited = await read();
  const after = await page.evaluate(() => window.spike.stats());
  assert.ok(after.revision > before.revision, 'camera input resets the accumulation revision');
  assert.ok(difference(orbited, indirect) > 0.1, 'camera input changes the image');
  assert.equal(after.uploads, 1, 'camera movement does not upload or regenerate geometry');
  await page.evaluate(async () => {
    window.spike.reset();
    await window.spike.idle();
  });
  assert.ok(
    difference(await read(), indirect) <= 1e-6,
    'camera reset reproduces the original image',
  );

  // Replace a still-refining revision; old completion callbacks must not count for it.
  await page.evaluate(async () => {
    const obsolete = window.spike.render({ samples: 128, seed: 9 });
    const current = window.spike.render({ samples: 8, seed: 7 });
    await Promise.all([obsolete, current]);
  });
  const final = await page.evaluate(() => window.spike.stats());
  assert.equal(final.completedSamples, 8, 'replacement revision has its own sample count');
  assert.equal(final.uploads, 1, 'sampling and lighting controls retain the geometry');

  // Measure partial visibility, not just an image difference or brighter lighting.
  const partialPixels = (shadowed, lit) => {
    let count = 0;
    for (let pixel = 128 * 48; pixel < 128 * 96; pixel++) {
      const p = pixel * 4;
      const denominator = lit[p] + lit[p + 1] + lit[p + 2];
      const ratio = (shadowed[p] + shadowed[p + 1] + shadowed[p + 2]) / denominator;
      if (denominator > 0.05 && ratio > 0.1 && ratio < 0.9) count++;
    }
    return count;
  };
  await render({ samples: 128, bounces: 1, shadows: true, lightRadius: 0.8 });
  const soft = await read();
  assert.ok(
    soft.every((value) => Number.isFinite(value) && value >= 0),
    'finite sphere-light radiance',
  );
  await render({ shadows: false });
  const softLit = await read();
  const pointPartial = partialPixels(direct, unshadowed);
  const softPartial = partialPixels(soft, softLit);
  assert.ok(
    softPartial > pointPartial + 10,
    `sphere light broadens penumbra: ${pointPartial} -> ${softPartial}`,
  );
  await render({ shadows: true });
  assert.ok(
    difference(await read(), soft) <= 1e-6,
    'sphere-light samples reproduce with the same seed',
  );

  await render({ samples: 16, lightRadius: 0.0001 });
  const tiny = await read();
  assert.ok(difference(tiny, direct) < 0.01, 'tiny emitter approaches the point-light result');
  const beforeInvalid = await page.evaluate(() => window.spike.stats());
  await assert.rejects(render({ lightRadius: -1 }), /Light radius/);
  await assert.rejects(render({ lightRadius: Number.NaN }), /Light radius/);
  assert.deepEqual(
    await page.evaluate(() => window.spike.stats()),
    beforeInvalid,
    'invalid radius preserves accepted settings and accumulation',
  );

  // Exercise the real range input: changing radius creates a new image revision.
  await page.locator('#light-radius').focus();
  await page.keyboard.press('End');
  await page.evaluate(() => window.spike.idle());
  assert.equal(await page.locator('#light-radius-value').textContent(), '1.00');
  const sliderStats = await page.evaluate(() => window.spike.stats());
  assert.equal(sliderStats.lightRadius, 1);
  assert.ok(sliderStats.revision > beforeInvalid.revision);
  assert.equal(sliderStats.uploads, 1, 'radius changes retain uploaded geometry');
  await render({ samples: 32, bounces: 3 });
  const screenshot = '/tmp/modeler-pathtracer-spike.png';
  await page.screenshot({ path: screenshot });
  const info = await page.evaluate(() => ({
    adapter: window.spike.adapter,
    stats: window.spike.stats(),
  }));
  await page.evaluate(() => window.spike.dispose());
  assert.equal(await page.evaluate(() => window.spike.stats().available), false);
  assert.deepEqual(errors, [], 'no uncaught page errors');
  assert.equal(await page.locator('#error').textContent(), '', 'no asynchronous WebGPU errors');
  console.log(
    JSON.stringify(
      {
        result: 'PASS',
        checks: [
          'DSL mesh',
          'real compute pixels',
          'shadows',
          'diffuse bounces',
          'fixed-seed repeat',
          'orbit/reset',
          'one geometry upload',
          'revision replacement',
          'sphere penumbra',
          'sphere repeatability',
          'point-light limit',
          'radius validation and slider',
          'dispose',
        ],
        directEnergy: energy(direct),
        indirectEnergy: energy(indirect),
        unshadowedEnergy: energy(unshadowed),
        pointPartialPixels: pointPartial,
        spherePartialPixels: softPartial,
        directStats,
        indirectStats,
        screenshot,
        ...info,
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  await server.close();
}
