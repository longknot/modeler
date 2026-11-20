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
  const visibilityChecks = await page.evaluate(async () => {
    await window.spike.idle();
    const { checkShadowVisibility } = await import('/spikes/webgpu-pathtracer/shadow-check.ts');
    return await checkShadowVisibility();
  });
  const render = (options) => page.evaluate((settings) => window.spike.render(settings), options);
  const read = () => page.evaluate(() => window.spike.readRadiance());
  const energy = (data) => data.reduce((sum, value, i) => sum + (i % 4 === 3 ? 0 : value), 0);
  const difference = (a, b) =>
    a.reduce((max, value, i) => Math.max(max, Math.abs(value - b[i])), 0);
  const compareShadowModes = async (expected, label) => {
    const before = await page.evaluate(() => window.spike.stats());
    await page.selectOption('#shadow-traversal', 'closest-hit');
    await page.evaluate(() => window.spike.idle());
    const reference = await page.evaluate(() => window.spike.stats());
    assert.equal(reference.shadowTraversal, 'closest-hit');
    assert.ok(
      difference(await read(), expected) <= 1e-6,
      `${label}: any-hit matches closest-hit shadows`,
    );
    assert.equal(reference.uploads, before.uploads, 'shadow mode retains geometry');
    assert.equal(reference.bvhBuilds, before.bvhBuilds, 'shadow mode retains BVH');
    assert.ok(reference.revision > before.revision, 'shadow mode restarts sampling');
    await page.selectOption('#shadow-traversal', 'any-hit');
    await page.evaluate(() => window.spike.idle());
    assert.ok(
      difference(await read(), expected) <= 1e-6,
      `${label}: any-hit restart reproduces radiance`,
    );
  };

  const directStats = await render({
    samples: 16,
    bounces: 1,
    shadows: true,
    seed: 7,
    lightRadius: 0,
  });
  const direct = await read();
  assert.equal(directStats.shadowTraversal, 'any-hit', 'early-exit shadows are the default');
  await compareShadowModes(direct, 'point light / BVH');
  const beforeInvalidShadow = await page.evaluate(() => window.spike.stats());
  await assert.rejects(render({ shadowTraversal: 'invalid' }), /shadow traversal/);
  assert.deepEqual(
    await page.evaluate(() => window.spike.stats()),
    beforeInvalidShadow,
    'invalid shadow mode preserves accepted state',
  );
  const checkTimings = (stats, count) => {
    const timing = stats.timings;
    assert.equal(timing.cpuSamples, count, 'CPU timing belongs to this revision');
    assert.equal(timing.cpuBatches, stats.completedBatches);
    assert.equal(stats.presentedSamples, count, 'the final preview contains every sample');
    assert.equal(stats.firstPresentedSamples, 1, 'first preview is immediate');
    assert.ok(stats.maxBatchSamples >= 1 && stats.maxBatchSamples <= 8);
    for (const metric of ['cpuEncode', 'queueWait']) {
      assert.ok(timing[metric].totalMs >= 0);
      assert.ok(timing[metric].maxMs >= timing[metric].meanMs);
    }
    if (timing.enabled) {
      assert.equal(timing.measuredSamples + timing.invalidSamples, count);
      assert.equal(timing.readbackBatches, Math.ceil(count / 32));
      assert.ok(timing.compute && timing.presentation && timing.gpuSpan);
      assert.ok(timing.measuredPresentations <= stats.presentations);
      assert.ok(timing.measuredBatches <= stats.completedBatches);
      if (!timing.invalidSamples) {
        assert.equal(timing.measuredPresentations, stats.presentations);
        assert.equal(timing.measuredBatches, stats.completedBatches);
      }
      assert.ok(
        timing.gpuSpan.totalMs + 1e-6 >= timing.compute.totalMs + timing.presentation.totalMs,
      );
    } else {
      assert.equal(timing.measuredSamples, 0);
      assert.equal(timing.compute, null);
    }
  };
  checkTimings(directStats, 16);
  const report = await page.evaluate(async () => {
    const outputs = [document.querySelector('#status'), document.querySelector('#timing-status')];
    const updates = [];
    const observer = new MutationObserver((records) => {
      const completed = window.spike.stats().completedSamples;
      for (const record of records) updates.push({ id: record.target.id, completed });
    });
    for (const output of outputs)
      observer.observe(output, { childList: true, subtree: true, characterData: true });
    try {
      const pending = window.spike.render({ samples: 35 });
      await Promise.resolve();
      const start = outputs.map((output) => output.textContent);
      updates.length = 0;
      await pending;
      await Promise.resolve();
      return {
        start,
        updates,
        stats: window.spike.stats(),
        final: outputs.map((output) => output.textContent),
      };
    } finally {
      observer.disconnect();
    }
  });
  assert.match(report.start[0], /Rendering/);
  assert.equal(report.start[1], '', 'stale measurements are cleared at restart');
  assert.deepEqual(report.updates.map((update) => update.id).sort(), ['status', 'timing-status']);
  assert.ok(
    report.updates.every((update) => update.completed === 35),
    'measurement outputs mutate only at completion',
  );
  assert.match(report.final[0], /35\/35 samples/);
  assert.match(report.final[1], /CPU encode\/submit/);
  checkTimings(report.stats, 35);
  await render({ samples: 16 });
  // Chromium's direct WebGPU -> 2D drawImage gives transparent pixels here,
  // although screenshots show the retained canvas correctly. Read the actual
  // composited preview at 1 CSS pixel per backing pixel, without a PNG dependency.
  const displayPixels = async () => {
    const style = await page.locator('#canvas').getAttribute('style');
    try {
      await page.evaluate(() => {
        const canvas = document.querySelector('#canvas');
        canvas.style.width = `${canvas.width}px`;
        canvas.style.height = `${canvas.height}px`;
        Object.assign(canvas.style, {
          position: 'fixed',
          left: '0px',
          top: '0px',
          borderRadius: '0px',
          zIndex: '10000',
        });
      });
      const png = await page.locator('#canvas').screenshot({ scale: 'css' });
      return await page.evaluate(async (base64) => {
        const bytes = Uint8Array.from(atob(base64), (value) => value.charCodeAt(0));
        const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        try {
          const target = new OffscreenCanvas(image.width, image.height);
          const context = target.getContext('2d');
          context.drawImage(image, 0, 0);
          return Array.from(context.getImageData(0, 0, image.width, image.height).data);
        } finally {
          image.close();
        }
      }, png.toString('base64'));
    } finally {
      await page.evaluate((previous) => {
        const canvas = document.querySelector('#canvas');
        if (previous === null) canvas.removeAttribute('style');
        else canvas.setAttribute('style', previous);
      }, style);
    }
  };
  const displayed = await displayPixels();
  assert.equal(displayed.length, direct.length);
  const srgb = (radiance) => {
    const mapped = 1 - Math.exp(-Math.max(radiance, 0));
    return Math.round(
      255 * (mapped <= 0.0031308 ? 12.92 * mapped : 1.055 * mapped ** (1 / 2.4) - 0.055),
    );
  };
  for (let i = 0; i < displayed.length; i++)
    assert.ok(
      Math.abs(displayed[i] - (i % 4 === 3 ? 255 : srgb(direct[i]))) <= 1,
      `presentation maps final radiance at channel ${i}: actual ${displayed[i]}, expected ${i % 4 === 3 ? 255 : srgb(direct[i])}`,
    );
  await page.locator('#batching').uncheck();
  await page.evaluate(() => window.spike.idle());
  const reference = await page.evaluate(() => window.spike.stats());
  assert.equal(reference.completedBatches, 16);
  assert.equal(reference.presentations, 16);
  assert.ok(difference(await read(), direct) <= 1e-6, 'batching preserves sample order/uniforms');
  assert.ok(
    difference(await displayPixels(), displayed) <= 1,
    'batching preserves displayed pixels',
  );
  await page.locator('#batching').check();
  await page.evaluate(() => window.spike.idle());
  if (directStats.timings.supported) {
    await page.locator('#gpu-timing').uncheck();
    await page.evaluate(() => window.spike.idle());
    assert.equal((await page.evaluate(() => window.spike.stats())).timings.enabled, false);
    assert.ok(difference(await read(), direct) <= 1e-6, 'profiling off preserves radiance');
    await page.locator('#gpu-timing').check();
    await page.evaluate(() => window.spike.idle());
    const batchStats = await render({ samples: 35 });
    checkTimings(batchStats, 35);
    assert.equal(batchStats.uploads, directStats.uploads, 'profiling toggle retains geometry');
    await render({ samples: 16 });
    assert.ok(difference(await read(), direct) <= 1e-6, 'timestamps preserve radiance');
  }
  assert.equal(directStats.triangles, 28, 'the existing DSL produces the triangle scene');
  assert.equal(directStats.completedSamples, 16, 'bounded sample budget completes');
  assert.ok(
    direct.every((value) => Number.isFinite(value) && value >= 0),
    'finite linear radiance',
  );
  assert.ok(energy(direct) > 100, 'the image is illuminated');
  await render({ traversal: 'brute-force' });
  await compareShadowModes(direct, 'point light / brute force');
  assert.ok(
    difference(await read(), direct) <= 1e-6,
    'BVH matches brute-force pixels with original triangle IDs',
  );
  await render({ traversal: 'bvh' });

  await render({ samples: 16, bounces: 1, shadows: false });
  const unshadowed = await read();
  assert.ok(energy(unshadowed) > energy(direct) * 1.02, 'occluders cast measurable shadows');

  const indirectStats = await render({ samples: 16, bounces: 3, shadows: true });
  const indirect = await read();
  await compareShadowModes(indirect, 'diffuse secondary paths / point light');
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
  checkTimings(final, 8);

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
  await compareShadowModes(soft, 'sphere light');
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

  // A preset change must replace geometry only after the old sample completes.
  await render({ samples: 1, bounces: 1 });
  await page.selectOption('#scene', 'tendrils-preview');
  await page.waitForFunction(
    () =>
      window.spike.stats().scene === 'tendrils-preview' &&
      !document.querySelector('#controls').disabled,
  );
  await page.evaluate(() => window.spike.idle());
  const previewStats = await page.evaluate(() => window.spike.stats());
  assert.equal(
    previewStats.triangles,
    18388,
    'preview includes coarser tendrils and four studio triangles',
  );
  assert.equal(previewStats.uploads, 2);
  assert.equal(previewStats.bvhBuilds, 2);
  const previewBvh = await read();
  await compareShadowModes(previewBvh, 'tendrils preview / sphere light');
  await render({ traversal: 'brute-force' });
  assert.ok(
    difference(await read(), previewBvh) <= 1e-5,
    'BVH matches brute force on the detailed preview mesh',
  );
  await render({ traversal: 'bvh' });

  await page.evaluate(async () => {
    await window.spike.selectScene('tendrils');
    await window.spike.idle();
  });
  const tendrilsStats = await page.evaluate(() => window.spike.stats());
  assert.equal(
    tendrilsStats.triangles,
    455048,
    'the full original tendrils is present with floor and back wall',
  );
  assert.equal(tendrilsStats.uploads, 3);
  assert.equal(tendrilsStats.bvhBuilds, 3);
  const tendrilsImage = await read();
  await compareShadowModes(tendrilsImage, 'full tendrils / sphere light');
  assert.ok(tendrilsImage.every(Number.isFinite), 'large-scene traversal returns finite radiance');
  assert.ok(energy(tendrilsImage) > 100, 'tendrils studio is illuminated');
  await assert.rejects(render({ traversal: 'brute-force' }), /20000 triangles/);
  await page.evaluate(async () => {
    window.spike.orbit(0.04, 0);
    await window.spike.idle();
  });
  assert.equal(
    await page.evaluate(() => window.spike.stats().bvhBuilds),
    3,
    'large-scene camera movement reuses BVH',
  );
  await page.evaluate(async () => {
    window.spike.reset();
    await window.spike.idle();
  });
  assert.ok(
    difference(await read(), tendrilsImage) <= 1e-6,
    'full-detail scene resets reproducibly',
  );
  await render({ samples: 8, bounces: 3 });
  const tendrilsScreenshot = '/tmp/modeler-pathtracer-tendrils.png';
  await page.screenshot({ path: tendrilsScreenshot });

  // Request replacements while refinement is active, and keep the newest selection.
  await page.evaluate(async () => {
    const old = window.spike.render({ samples: 32 });
    await Promise.all([
      window.spike.selectScene('tendrils-preview'),
      window.spike.selectScene('boxes'),
      old,
    ]);
    await window.spike.idle();
  });
  const restored = await page.evaluate(() => window.spike.stats());
  assert.equal(restored.scene, 'boxes');
  assert.equal(restored.triangles, 28, 'switching back does not retain tendril triangles');
  assert.equal(restored.bvhBuilds, 4, 'superseded scene requests do not build geometry');
  assert.equal(restored.uploads, 4);
  await render({ samples: 16, bounces: 1, shadows: true, seed: 7, lightRadius: 0 });
  assert.ok(
    difference(await read(), direct) <= 1e-6,
    'returning to boxes reproduces the original scene',
  );

  await render({ samples: 1 });
  await page.evaluate(async () => {
    window.spike.orbit(0.05, 0.025);
    await window.spike.idle();
  });
  const beforeResize = await read();
  const resizeStats = await page.evaluate(() => window.spike.stats());
  assert.deepEqual(
    await page
      .locator('#resolution option')
      .evaluateAll((options) => options.map((option) => option.value)),
    ['128', '256', '512', '768', '1024'],
  );
  for (const width of [512, 768, 1024, 128]) {
    await page.selectOption('#resolution', String(width));
    await page.waitForFunction(
      (size) =>
        window.spike.stats().width === size && !document.querySelector('#controls').disabled,
      width,
    );
    await page.evaluate(() => window.spike.idle());
    const stats = await page.evaluate(() => window.spike.stats());
    assert.equal(stats.height, (width * 3) / 4);
    assert.equal(
      stats.completedSamples,
      1,
      'resize restarts and completes the selected sample budget',
    );
    assert.equal(stats.uploads, resizeStats.uploads, 'resize retains uploaded geometry');
    assert.equal(stats.bvhBuilds, resizeStats.bvhBuilds, 'resize retains the BVH');
    const pixels = await read();
    assert.equal(
      pixels.length,
      ((width * width * 3) / 4) * 4,
      'readback uses the selected dimensions',
    );
    assert.ok(pixels.every(Number.isFinite), 'resized render has finite radiance');
    checkTimings(stats, 1);
  }
  assert.ok(
    difference(await read(), beforeResize) <= 1e-6,
    'resolution round trip preserves the rotated camera',
  );
  const beforeInvalidSize = await page.evaluate(() => window.spike.stats());
  await assert.rejects(
    page.evaluate(() => window.spike.setResolution(1025)),
    /Width/,
  );
  assert.deepEqual(
    await page.evaluate(() => window.spike.stats()),
    beforeInvalidSize,
    'invalid resolution preserves state',
  );

  await page.evaluate(async () => {
    const old = window.spike.render({ samples: 128 });
    await Promise.all([old, window.spike.setResolution(512), window.spike.setResolution(256)]);
    await window.spike.idle();
  });
  assert.equal(
    await page.evaluate(() => window.spike.stats().width),
    256,
    'latest rapid resolution request wins',
  );
  await render({ samples: 1 });
  await page.evaluate(async () => {
    await Promise.all([
      window.spike.selectScene('tendrils-preview'),
      window.spike.setResolution(128),
    ]);
    await window.spike.idle();
  });
  const combined = await page.evaluate(() => window.spike.stats());
  assert.equal(combined.scene, 'tendrils-preview', 'combined requests retain desired scene');
  assert.equal(combined.width, 128, 'combined requests retain desired resolution');
  assert.equal(combined.uploads, 5);
  assert.equal(combined.bvhBuilds, 5);
  assert.equal(
    await page.locator('#error').textContent(),
    '',
    'target replacement causes no WebGPU errors',
  );

  const defaultPage = await browser.newPage();
  await defaultPage.goto(`http://127.0.0.1:${address.port}/spikes/webgpu-pathtracer/`);
  await defaultPage.waitForFunction(
    () => window.spike || document.querySelector('#error').textContent,
  );
  assert.equal(await defaultPage.locator('#error').textContent(), '');
  await defaultPage.evaluate(() => window.spike.render({ samples: 1, bounces: 1 }));
  assert.equal(
    await defaultPage.evaluate(() => window.spike.stats().width),
    512,
    'default resolution is higher',
  );
  assert.equal(await defaultPage.locator('#resolution').inputValue(), '512');
  assert.match(
    await defaultPage.locator('#status').textContent(),
    /512 × 384/,
    'status reports real pixel dimensions',
  );
  await defaultPage.evaluate(() => window.spike.dispose());
  await defaultPage.close();
  const noTiming = await browser.newPage();
  noTiming.on('pageerror', (error) => errors.push(error.message));
  await noTiming.goto(
    `http://127.0.0.1:${address.port}/spikes/webgpu-pathtracer/?width=64&timing=off`,
  );
  await noTiming.waitForFunction(
    () => window.spike || document.querySelector('#error').textContent,
  );
  assert.equal(await noTiming.locator('#error').textContent(), '');
  const noTimingStats = await noTiming.evaluate(() => window.spike.render({ samples: 2 }));
  assert.equal(noTimingStats.timings.supported, false, 'no optional feature requested');
  checkTimings(noTimingStats, 2);
  assert.equal(await noTiming.locator('#gpu-timing').isDisabled(), true);
  assert.match(await noTiming.locator('#timing-status').textContent(), /unavailable/i);
  await noTiming.evaluate(() => window.spike.dispose());
  await noTiming.close();
  const cheap = await browser.newPage();
  cheap.on('pageerror', (error) => errors.push(error.message));
  await cheap.goto(
    `http://127.0.0.1:${address.port}/spikes/webgpu-pathtracer/?width=64&timing=off`,
  );
  await cheap.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await cheap.locator('#error').textContent(), '');
  // Cadence assertions need a foreground, warmed renderer, as do manual timing
  // comparisons. Background callback delays must not force the fallback estimate.
  await cheap.bringToFront();
  await cheap.evaluate(() => window.spike.render({ samples: 8, bounces: 1 }));
  const cheapStats = await cheap.evaluate(() => window.spike.render({ samples: 35, bounces: 1 }));
  checkTimings(cheapStats, 35);
  assert.ok(
    cheapStats.completedBatches < 35,
    `cheap samples share submissions/completion waits: ${JSON.stringify(cheapStats)}`,
  );
  assert.ok(cheapStats.presentations < 35, 'preview refresh is throttled');
  assert.ok(cheapStats.maxBatchSamples > 1, 'adaptive batch growth is exercised');
  await cheap.evaluate(() => {
    void window.spike.render({ samples: 1024 });
  });
  await cheap.waitForFunction(() => {
    const stats = window.spike.stats();
    return stats.maxBatchSamples > 1 && stats.completedSamples < 1024;
  });
  const replacedBatch = await cheap.evaluate(async () => {
    window.spike.orbit(0.1, -0.05);
    return await window.spike.render({ samples: 17 });
  });
  checkTimings(replacedBatch, 17);
  assert.equal(
    replacedBatch.uploads,
    cheapStats.uploads,
    'camera replacement during batching retains geometry',
  );
  assert.ok(replacedBatch.revision > cheapStats.revision);
  await cheap.evaluate(() => window.spike.dispose());
  await cheap.close();
  await page.evaluate(() => window.spike.render({ samples: 128 }));
  const disposedRender = await page.evaluate(async () => {
    const pending = window.spike.render({ samples: 128 });
    window.spike.dispose();
    try {
      await pending;
      return 'unexpected completion';
    } catch (error) {
      return String(error);
    }
  });
  assert.match(disposedRender, /Experiment unavailable/, 'active render rejects after disposal');
  await page.waitForTimeout(100);
  await page.evaluate(() => window.spike.dispose());
  assert.equal(await page.evaluate(() => window.spike.stats().available), false);
  assert.deepEqual(errors, [], 'no uncaught page errors');
  assert.equal(await page.locator('#error').textContent(), '', 'no asynchronous WebGPU errors');
  console.log(
    JSON.stringify(
      {
        result: 'PASS',
        timestampStatus: directStats.timings.supported
          ? 'PASS'
          : 'SKIP: timestamp-query unavailable',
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
          'BVH/brute-force equivalence',
          'scene selector and tendrils preview',
          'full tendrils with studio',
          'BVH reuse and scene replacement',
          'resolution selection and BVH reuse',
          'concurrent scene and resolution replacement',
          'higher default resolution',
          'GPU timestamps and full/partial batches',
          'profiling on/off radiance equivalence and revision reset',
          'timestamp feature unavailable',
          'adaptive/reference radiance and displayed pixel equivalence',
          'bounded batching and fewer submissions/previews',
          'camera replacement during adaptive batching',
          'completion-only DOM measurement reporting',
          'directed GPU visibility and early-exit witnesses',
          'any-hit/closest-hit shadows and reference selector',
          'shadow traversal validation and geometry reuse',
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
        tendrilsScreenshot,
        previewStats,
        tendrilsStats,
        cheapStats,
        replacedBatch,
        visibilityChecks,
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
