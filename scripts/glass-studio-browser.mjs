import { writeFile } from 'node:fs/promises';
import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  const result = await page.evaluate(async () => {
    const { createModeler } = await import('/src/index.ts');
    const { createWebGPUPathTracerBackend } = await import('/src/render/index.ts');
    const source = await (await fetch('/test/fixtures/models/glass.mdg')).text();
    const backend = await createWebGPUPathTracerBackend(document.createElement('canvas'), {
      captureSamples: 64,
      previewSamples: 1,
      maxSurfaceInteractions: 6,
      seed: 123,
    });
    const view = createModeler({ backend });
    try {
      const compiled = view.compile(source);
      if (!compiled.ok) throw Error(JSON.stringify(compiled));
      const pixels = await backend.capturePixels(256, 256);
      let sum = 0;
      let colored = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        sum += (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
        if (
          Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) -
            Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) >
          30
        )
          colored++;
      }
      const mean = sum / (256 * 256);

      const png = new Uint8Array(await (await view.exportPNG(256, 256)).arrayBuffer());
      let binary = '';
      for (const value of png) binary += String.fromCharCode(value);
      return { mean, colored, png: btoa(binary) };
    } finally {
      view.dispose();
    }
  });
  await writeFile('/tmp/glass-studio.png', Buffer.from(result.png, 'base64'));
  if (result.mean < 45 || result.colored < 1000)
    throw Error(`Studio too dark/flat: ${result.mean},${result.colored}`);
  if (errors.length) throw Error(errors.join('\n'));
  console.log(
    'PASS [RND-R102] bright glass studio',
    JSON.stringify({ mean: result.mean, colored: result.colored, image: '/tmp/glass-studio.png' }),
  );
  await page.close();
});
