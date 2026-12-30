import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  await page.route('**/__triangles__', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  );
  await page.goto(new URL('/__triangles__', url).href);
  const comparisons = await page.evaluate(async () => {
    const { createWebGPUBackend } = await import('/src/render/index.ts');
    const identity = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    const frame = {
      viewProjection: identity,
      bones: [identity, identity.slice()],
      cameraPosition: [0, 0, 3],
      lights: [{ position: [0, 2, 2], color: [0.6, 0.6, 0.6], radius: 0.1 }],
    };
    const images = { Tile: { width: 1, height: 1, data: Uint8Array.of(128, 255, 170, 255) } };
    function strips(y, textured, expanded) {
      const ids = Uint32Array.of(1, 0xffffffff, 0, 1, 0, 1, 0, 1);
      const positions = [];
      for (let i = 0; i < ids.length; i++) {
        const x = i / 4 - 1;
        positions.push(x, y, 0, 1, x + 0.25, y, 0, 1, x, y + 0.8, 0, 1);
      }
      const materials = [
        [0.4, 0.1, 0.2],
        [0.12, 0.7, 0.4],
      ].map((baseColor, i) => ({
        model: 'surface-v1',
        baseColor,
        emission: [0.04, 0, 0.13],
        metallicity: 0.3,
        glossiness: 0.5,
        transmission: 0.12,
        ior: 1.55,
        reflectivity: 0.18,
        ...(i && textured
          ? {
              texture: 'Tile',
              textureFilter: 'linear',
              textureWrap: 'repeat',
              uvScale: [1, 1],
              uvOffset: [0, 0],
            }
          : {}),
      }));
      // Unreferenced rows force the cost guard without changing a drawn triangle.
      if (expanded) materials.push(...Array(32).fill(materials[0]));
      return {
        materials,
        materialIds: ids,
        positions: Float32Array.from(positions),
        colors: new Float32Array(96).fill(0.7),
        weights: new Float32Array(96),
        normals: Float32Array.from({ length: 72 }, (_, i) => Number(i % 3 === 2)),
        bones: new Uint16Array(24).fill(1),
      };
    }
    const original = GPURenderPassEncoder.prototype.setPipeline;
    let used = 0;
    GPURenderPassEncoder.prototype.setPipeline = function (p) {
      if (p.label === 'triangle-materials') used++;
      return original.call(this, p);
    };
    let checks = 0;
    try {
      for (const options of [
        { sampleCount: 1 },
        { images, materialPreview: true },
        { planarReflection: { roughness: 0 }, shadows: { mode: 'contact', resolution: 128 } },
      ]) {
        const backend = await createWebGPUBackend(document.createElement('canvas'), options);
        try {
          backend.resize(256, 128, 1);
          for (const x of [0, 0.1]) {
            frame.bones[1][12] = x;
            let reference;
            for (const count of [0, 1, 2]) {
              used = 0;
              backend.uploadParts(
                [-0.9, 0.1].map((y, i) => strips(y, !!options.images, i >= count)),
              );
              backend.render(frame);
              const pixels = await backend.capturePixels(256, 128);
              if (used !== count * (options.planarReflection ? 4 : 2))
                throw Error(`Unexpected lookup passes: ${used}`);
              if (new Set(pixels).size < 6) throw Error('Empty image');
              if (!count) reference = pixels;
              else {
                if (pixels.some((v, i) => v !== reference[i])) throw Error('Pixel mismatch');
                checks++;
              }
            }
          }
        } finally {
          backend.dispose();
        }
      }
    } finally {
      GPURenderPassEncoder.prototype.setPipeline = original;
    }
    return checks;
  });
  console.log(`Matched ${comparisons} WebGPU studio captures`);
  await page.close();
});
