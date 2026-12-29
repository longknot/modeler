import { withBrowser } from '../webgpu-pathtracer/browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  await page.route('**/__palette__', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  );
  await page.goto(new URL('/__palette__', url).href);
  await page.evaluate(async () => {
    const { renderer, pack, submit } = await import('/spikes/game-materials/palette.mjs');
    const check = (ok, message) => {
      if (!ok) throw Error(message);
    };
    const merged = [];
    const record = (first, count) => merged.push([first, count]);
    submit([], record);
    submit(
      [
        { first: 3, count: 3 },
        { first: 6, count: 6 },
        { first: 15, count: 3 },
      ],
      record,
    );
    submit([{ first: 18, count: 3 }], record);
    check(JSON.stringify(merged) === '[[3,9],[15,3],[18,3]]', 'Culled gap or pass boundary lost');

    const identity = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    const frame = { viewProjection: identity, bones: [identity], cameraPosition: [0, 0, 3] };
    const materials = Array.from({ length: 17 }, (_, i) => ({
      model: 'surface-v1',
      baseColor: [i / 16, 0.25, 1 - i / 16],
      glossiness: i / 16,
      metallicity: 0.25,
      transmission: 0.1,
      ior: 1.5,
      emission: [0.1, 0, i / 64],
      reflectivity: 0.2,
    }));
    function strips(ids) {
      const positions = ids.flatMap((_, i) => {
        const x = (i * 2) / ids.length - 1;
        return [x, -0.9, 0, 1, x + 2 / ids.length, -0.9, 0, 1, x, 0.9, 0, 1];
      });
      return {
        positions: Float32Array.from(positions),
        normals: Float32Array.from({ length: ids.length * 9 }, (_, i) => Number(i % 3 === 2)),
        colors: new Float32Array(positions.length).fill(0.7),
        weights: Float32Array.from(positions, (_, i) => (i % 7) / 8),
        bones: new Uint16Array(ids.length * 3),
        materials,
        materialIds: Uint32Array.from(ids),
      };
    }
    const sparse = strips([16, 0, 16]);
    const old = sparse.weights.slice();
    const packed = pack(sparse, 16);
    check(
      packed.indices.join() === '0,0,0,1,1,1,0,0,0' && packed.data.length === 192,
      'Sparse slots',
    );
    check(
      old.every((v, i) => sparse.weights[i] === v),
      'Changed UVs or weights',
    );
    // Distinct high bone IDs catch truncation and swapped halfwords.
    const fixture = { ...sparse, bones: Uint16Array.of(0, 1, 255, 256, 300, 65535, 11, 12, 13) };
    const pair = pack(fixture, 16, 'pair').indices;
    const interleaved = pack(fixture, 16, 'interleaved').indices;
    const floats = new Float32Array(interleaved.buffer);
    check(pair.byteLength === 9 * 4 && interleaved.byteLength === 9 * 64, 'Wrong packed size');
    for (let i = 0; i < 9; i++) {
      const expected = [fixture.bones[i], packed.indices[i]];
      for (const [j, value] of expected.entries()) {
        check(
          pair[2 * i + j] === value && interleaved[32 * i + 30 + j] === value,
          'Wrong packed index',
        );
      }
      const fields = [fixture.positions, fixture.colors, fixture.weights, fixture.normals];
      for (const [k, field] of fields.entries()) {
        const width = k === 3 ? 3 : 4;
        for (let j = 0; j < width; j++)
          check(floats[16 * i + 4 * k + j] === field[width * i + j], 'Wrong float offset');
      }
    }
    const legacy = strips([0, 1]);
    legacy.materials = undefined;
    legacy.materialIds = undefined;
    const textured = {
      ...strips([0, 1]),
      materials: [
        {
          ...materials[0],
          texture: 'dot',
          textureWrap: 'repeat',
          textureFilter: 'nearest',
          uvScale: [1, 1],
          uvOffset: [0, 0],
        },
        materials[1],
      ],
    };
    check(!pack(textured, 16), 'Packed a texture');
    const options = { materialPreview: true };
    const plain = [
      [sparse, 2],
      [strips([0, 1, 0xffffffff]), 0],
      [legacy, 0],
      [strips([4, 4]), 0],
      [strips([...Array(16).keys()]), 16],
      [strips([...Array(17).keys()]), 0],
      [sparse, 2],
    ];
    async function compare(config, cases) {
      const refs = [];
      for (const size of [0, 16]) {
        const canvas = document.createElement('canvas');
        const { backend, slots } = renderer(canvas, config, size);
        check(!!slots === (size > 0 && config === options), 'Unexpected profile decision');
        backend.resize(128, 64, 1);
        for (const [i, [g, count]] of cases.entries()) {
          backend.upload(g);
          backend.render(frame);
          const pixels = await backend.capturePixels(128, 64);
          check(new Set(pixels).size > 3, `Blank panel ${i}`);
          if (i === 0 && config === options) {
            let rejected = false;
            try {
              backend.upload(strips([0, 17]));
            } catch (error) {
              rejected = error.code === 'RND-E008';
            }
            check(rejected, 'Accepted invalid material ID');
            backend.render(frame);
            const previous = await backend.capturePixels(128, 64);
            check(
              previous.every((b, j) => b === pixels[j]),
              'Rejected upload changed active geometry',
            );
          }
          if (!size) refs.push(pixels);
          else {
            check((slots?.() ?? 0) === count, `Unexpected slots for ${i}`);
            check(
              pixels.every((b, j) => b === refs[i][j]),
              `Changed pixels for ${i}`,
            );
          }
        }
        backend.dispose();
        canvas.getContext('webgl2').getExtension('WEBGL_lose_context')?.loseContext();
      }
    }
    await compare(options, plain);
    await compare(
      { ...options, images: { dot: { width: 1, height: 1, data: Uint8Array.of(128, 0, 0, 255) } } },
      [[textured, 0]],
    );
    await compare(
      {
        ...options,
        surfaceShader:
          'vec4 shadeSurface(vec4 shaded,vec3 base,vec3 normal,vec3 eye){return vec4(vWeight.xy,base.b,1.);}',
      },
      [[sparse, 0]],
    );
  });
  await page.close();
  console.log('Palette, gap, fallback and capture checks passed');
});
