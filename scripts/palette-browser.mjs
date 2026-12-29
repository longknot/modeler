import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  await page.route('**/__palette__', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  );
  await page.goto(new URL('/__palette__', url).href);
  await page.evaluate(async () => {
    const { createWebGL2Backend } = await import('/src/render/index.ts');
    const identity = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    const frame = {
      viewProjection: identity,
      bones: [identity, identity],
      cameraPosition: [0, 0, 3],
    };
    function strips(y, count) {
      const materialIds = Uint32Array.from({ length: count }, (_, i) => i % 2);
      const positions = [];
      for (let i = 0; i < count; i++) {
        const x = (2 * i) / count - 1;
        positions.push(x, y, 0, 1, x + 2 / count, y, 0, 1, x, y + 0.8, 0, 1);
      }
      return {
        positions: Float32Array.from(positions),
        normals: Float32Array.from({ length: 9 * count }, (_, i) => Number(i % 3 === 2)),
        weights: new Float32Array(count * 12),
        colors: new Float32Array(count * 12),
        bones: new Uint16Array(count * 3).fill(1),
        materialIds,
        materials: [
          [0.8, 0.1, 0.3],
          [0.2, 0.7, 0.1],
        ].map((baseColor) => ({
          model: 'surface-v1',
          baseColor,
          emission: [0, 0, 0.1],
          metallicity: 0.2,
          glossiness: 0.5,
          transmission: 0,
          ior: 1.5,
          reflectivity: 0.2,
        })),
      };
    }
    const refs = [];
    for (const packed of [false, true]) {
      const canvas = document.createElement('canvas');
      const backend = createWebGL2Backend(canvas, {
        materialPreview: true,
        ...(packed ? {} : { images: {} }),
      });
      backend.resize(256, 128, 1);
      const first = strips(-0.9, 64);
      const second = strips(0.1, 6);
      const gl = canvas.getContext('webgl2');
      const draw = gl.drawArrays.bind(gl);
      let draws = 0;
      gl.drawArrays = (...args) => {
        draws++;
        draw(...args);
      };
      async function check(i, expected) {
        draws = 0;
        backend.render(frame);
        if (draws !== expected) throw Error(`Incorrect draw count ${draws}`);
        const pixels = await backend.capturePixels(256, 128);
        if (new Set(pixels).size < 5) throw Error('Blank capture');
        if (!packed) refs[i] = pixels;
        else if (pixels.some((b, j) => b !== refs[i][j])) throw Error(`Capture mismatch ${i}`);
      }
      backend.upload(first);
      await check(0, packed ? 1 : 64);
      backend.upload(second);
      await check(1, 6);
      backend.upload(first);
      await check(0, packed ? 1 : 64);
      backend.uploadParts([first, second]);
      await check(2, packed ? 7 : 70);
      first.materialIds.fill(0);
      const extension = gl.getExtension('WEBGL_lose_context');
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error('Context recovery timed out')), 10000);
        canvas.addEventListener(
          'webglcontextrestored',
          () => {
            clearTimeout(timeout);
            resolve();
          },
          { once: true },
        );
        canvas.addEventListener(
          'webglcontextlost',
          () => setTimeout(() => extension.restoreContext(), 50),
          { once: true },
        );
        extension.loseContext();
      });
      await check(2, packed ? 7 : 70);
      backend.dispose();
    }
  });
  await page.close();
  console.log('Packed studio captures, replacement, mixed parts and restoration passed');
});
