import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  await page.route('**/__relief__', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto(new URL('/__relief__', url).href);
  console.log(
    await page.evaluate(async () => {
      const { createModelerAsync, compileGeometry } = await import('/src/index.ts');
      const data = Float32Array.from({ length: 33 * 33 }, (_, i) => {
        const x = ((i % 33) - 16) / 8;
        const y = (Math.floor(i / 33) - 16) / 8;
        return Math.exp(-x * x - y * y);
      });
      const heightMaps = { H: { width: 33, height: 33, data } };
      const checks = [];
      for (const backend of ['webgl2', 'webgpu']) {
        const element = document.createElement('canvas');
        const view = await createModelerAsync({ element, backend, heightMaps });
        try {
          view.resize(256, 256);
          for (const [name, body, level] of [
            [
              'terrain',
              `VERTEX {x -1 y -1} VERTEX {x 1 y -1 u 1} VERTEX {x 1 y 1 u 1 v 1}
        VERTEX {x -1 y -1} VERTEX {x 1 y 1 u 1 v 1} VERTEX {x -1 y 1 v 1}`,
              6,
            ],
            ['ball', 'BALL {}', 2],
          ]) {
            let flat;
            for (const amplitude of [0, 0.45]) {
              const source = `startshape S
material M {basecolor .2 .6 .8 displacement "H" midpoint 0 interpolation spline subdivision ${level} amplitude ${amplitude}}
rule S {material M ${body}}`;
              const r = view.compile(source);
              if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
              const g = view.getGeometry();
              const headless = compileGeometry(source, { heightMaps }).geometry;
              if (
                !headless ||
                headless.positions.length !== g.positions.length ||
                !g.positions.every((p, i) => p === headless.positions[i])
              )
                throw Error('Headless mismatch');
              const image = await createImageBitmap(await view.exportPNG(256, 256));
              const ctx = new OffscreenCanvas(256, 256).getContext('2d');
              ctx.drawImage(image, 0, 0);
              image.close();
              const pixels = ctx.getImageData(0, 0, 256, 256).data;
              if (flat) {
                let changed = 0;
                for (let i = 0; i < pixels.length; i += 4) {
                  if (Math.abs(pixels[i + 1] - flat[i + 1]) > 2) changed++;
                }
                if (changed < 100) throw Error(`${backend} ${name} unchanged`);
                checks.push({ backend, name, triangles: g.positions.length / 12, changed });
              }
              flat = pixels;
            }
          }
        } finally {
          view.dispose();
        }
      }
      return checks;
    }),
  );
});
