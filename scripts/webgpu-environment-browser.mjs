import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';

export async function checkEnvironments(demos = []) {
  await withBrowser(async ({ browser, url }) => {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/__raster_environment__', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
    );
    await page.goto(new URL('/__raster_environment__', url).href);
    console.log(
      await page.evaluate(async (demos) => {
        const { createWebGPUBackend: create } = await import('/src/render/webgpu.ts');
        const { createModeler } = await import('/src/index.ts');
        const { decodeRadianceHDR } = await import('/src/scene/index.ts');
        const check = (v, message) => {
          if (!v) throw Error(message);
        };
        const identity = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
        const frame = { viewProjection: identity, bones: [identity], cameraPosition: [0, 0, -2] };
        const base = {
          model: 'surface-v1',
          baseColor: [1, 1, 1],
          emission: [0, 0, 0],
          reflectivity: 0,
          metallicity: 0,
          glossiness: 1,
          transmission: 0,
          ior: 1.5,
        };
        const geometry = (material = base, reverse = false) => ({
          positions: Float32Array.from(
            reverse
              ? [-100, -100, 0, 1, 0, 100, 0, 1, 100, -100, 0, 1]
              : [-100, -100, 0, 1, 100, -100, 0, 1, 0, 100, 0, 1],
          ),
          normals: Float32Array.from([0, 0, -1, 0, 0, -1, 0, 0, -1]),
          colors: new Float32Array(12).fill(1),
          weights: new Float32Array(12),
          bones: new Uint16Array(3),
          materials: [material],
          materialIds: new Uint32Array([0]),
        });
        const empty = {
          positions: new Float32Array(),
          normals: new Float32Array(),
          colors: new Float32Array(),
          weights: new Float32Array(),
          bones: new Uint16Array(),
        };
        const uniform = { width: 1, height: 1, pixels: new Float32Array([0.4, 0.2, 0.1]) };
        const center = (pixels, width = 8) =>
          Array.from(
            pixels.slice(
              (Math.floor(width / 2) * width + Math.floor(width / 2)) * 4,
              (Math.floor(width / 2) * width + Math.floor(width / 2)) * 4 + 3,
            ),
          );
        const equal = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
        const mappedByte = (linear) => {
          const tone = 1 - Math.exp(-linear);
          return Math.round(
            255 * (tone <= 0.0031308 ? tone * 12.92 : 1.055 * tone ** (1 / 2.4) - 0.055),
          );
        };
        const expected = [0.4, 0.2, 0.1].map(mappedByte);
        const nearRGB = (a, b, message) =>
          check(
            a.every((v, i) => Math.abs(v - b[i]) <= 2),
            `${message}: ${a} != ${b}`,
          );
        // Independent current-profile baseline: ambient .15, signed normals,
        // canonical depth and straight-alpha capture on unassigned geometry.
        const { DEFAULT_WEBGPU_SHADER } = await import('/src/render/webgpu-shaders.ts');
        for (const options of [{}, { shader: DEFAULT_WEBGPU_SHADER }]) {
          const backend = await create(document.createElement('canvas'), options);
          try {
            const models = backend.getCapabilities().supportedMaterialModels;
            check(
              options.shader ? models.length === 0 : equal(models, ['surface-v1']),
              'Only built-in no-map shaders support the studio material preview',
            );
            const g = { ...geometry(), materials: undefined, materialIds: undefined };
            g.colors.fill(0);
            for (let v = 0; v < 3; v++) {
              g.colors[v * 4] = 1;
              g.normals[v * 3 + 2] = 1;
            }
            backend.upload(g);
            backend.render(frame);
            nearRGB(center(await backend.capturePixels(8, 8)), [38, 0, 0], 'No-map ambient');
            const lights = {
              ...frame,
              cameraPosition: [0, 0, -100],
              lights: [{ position: [0, 0, 10], color: [0.5, 0.5, 0.5] }],
            };
            backend.render(lights);
            const lit = center(await backend.capturePixels(8, 8));
            for (let v = 0; v < 3; v++) g.normals[v * 3 + 2] = -1;
            backend.upload(g);
            backend.render(lights);
            const dark = center(await backend.capturePixels(8, 8));
            check(lit[0] > dark[0] + 80 && dark[0] === 38, 'No-map signed normals');
            for (let v = 0; v < 3; v++) g.colors[v * 4 + 3] = -0.5;
            backend.upload(g);
            backend.render(frame);
            const alpha = await backend.capturePixels(8, 8);
            nearRGB(center(alpha), [38, 0, 0], 'Straight alpha RGB');
            check(Math.abs(alpha[(4 * 8 + 4) * 4 + 3] - 128) <= 1, 'No-map alpha');
            const depth = {
              positions: Float32Array.from([
                ...g.positions,
                ...Array.from(g.positions, (v, i) => (i % 4 === 2 ? 0.5 : v)),
              ]),
              normals: Float32Array.from([...g.normals, ...g.normals]),
              weights: new Float32Array(24),
              bones: new Uint16Array(6),
              colors: Float32Array.from([
                1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0,
              ]),
            };
            backend.upload(depth);
            backend.render(frame);
            nearRGB(center(await backend.capturePixels(8, 8)), [38, 0, 0], 'No-map depth ordering');
          } finally {
            backend.dispose();
          }
        }
        const textureRecords = [];
        const devices = [];
        const gpuErrors = [];
        const oldTexture = GPUDevice.prototype.createTexture;
        const oldDevice = GPUAdapter.prototype.requestDevice;
        GPUAdapter.prototype.requestDevice = async function (...args) {
          const result = await oldDevice.apply(this, args);
          devices.push(result);
          result.addEventListener('uncapturederror', (event) =>
            gpuErrors.push(event.error.message),
          );
          return result;
        };
        GPUDevice.prototype.createTexture = function (descriptor) {
          const texture = oldTexture.call(this, descriptor);
          if (descriptor.label?.startsWith('webgpu-environment-')) {
            const record = { texture, destroys: 0 };
            textureRecords.push(record);
            const destroy = texture.destroy.bind(texture);
            texture.destroy = () => {
              record.destroys++;
              destroy();
            };
          }
          return texture;
        };
        const screenshots = [];
        try {
          const pixels = uniform.pixels.slice();
          const pending = create(document.createElement('canvas'), {
            environmentMap: { ...uniform, pixels },
          });
          pixels.fill(0);
          const backend = await pending;
          try {
            check(
              backend.getCapabilities().supportedMaterialModels.includes('surface-v1'),
              'Mapped capability missing',
            );
            backend.upload(empty);
            backend.render(frame);
            nearRGB(
              center(await backend.capturePixels(8, 8)),
              expected,
              'Background/option snapshot',
            );
            for (const material of [
              base,
              { ...base, reflectivity: 1 },
              { ...base, transmission: 1 },
            ]) {
              backend.upload(geometry(material));
              backend.render(frame);
              nearRGB(
                center(await backend.capturePixels(8, 8)),
                expected,
                'Constant diffuse/mirror/glass',
              );
            }
            const legacy = { ...geometry(), materials: undefined, materialIds: undefined };
            legacy.colors.fill(0);
            for (let vertex = 0; vertex < 3; vertex++) {
              legacy.colors[vertex * 4] = 1;
              legacy.colors[vertex * 4 + 3] = -0.5;
              legacy.weights[vertex * 4 + 2] = 1 / 3;
            }
            backend.upload(legacy);
            backend.render(frame);
            const tinted = await backend.capturePixels(8, 8);
            nearRGB(center(tinted), [0, mappedByte(0.2), 0], 'Mapped legacy hue tint');
            check(Math.abs(tinted[(4 * 8 + 4) * 4 + 3] - 128) <= 1, 'Mapped legacy straight alpha');
            const g = geometry({ ...base, baseColor: [1, 0, 0] });
            backend.upload(g);
            backend.render(frame);
            const accepted = await backend.capturePixels(8, 8);
            g.materials[0].baseColor = [0, 1, 0];
            check(
              equal(accepted, await backend.capturePixels(8, 8)),
              'Caller material mutation leaked',
            );
            backend.upload(g);
            check(
              !equal(accepted, await backend.capturePixels(8, 8)),
              'Material-only upload ignored',
            );
            const green = await backend.capturePixels(8, 8);
            for (const invalid of [
              { ...g, materials: [{ ...g.materials[0], ior: 5 }] },
              { ...g, positions: new Float32Array(g.positions).fill(1000001) },
            ]) {
              let rejected = false;
              try {
                backend.upload(invalid);
              } catch (e) {
                rejected = e.code === 'RND-E008';
              }
              check(rejected, 'Numeric-domain geometry accepted');
            }
            for (const invalid of [
              { ...frame, cameraPosition: [1e300, 0, 0] },
              { ...frame, viewProjection: new Float32Array(16) },
            ]) {
              let rejected = false;
              try {
                backend.render(invalid);
              } catch (e) {
                rejected = e.code === 'RND-E008';
              }
              check(rejected, 'Invalid mapped frame accepted');
            }
            check(
              equal(green, await backend.capturePixels(8, 8)),
              'Rejected input changed accepted state',
            );
            const saved = backend.capturePixels(8, 8);
            backend.upload(geometry({ ...base, baseColor: [0, 0, 1] }));
            backend.resize(40, 20, 1);
            backend.render(frame);
            check(
              equal(await saved, green),
              'In-flight capture changed after upload/resize/render',
            );
            const [a, b] = await Promise.all([
              backend.capturePixels(8, 8),
              backend.capturePixels(8, 8),
            ]);
            check(equal(a, b), 'Concurrent mapped captures differ');
            // A zero palette still suppresses mesh vertices while background stays visible.
            backend.render({ ...frame, bones: [identity, new Float32Array(16)] });
            const hidden = geometry();
            hidden.bones.fill(1);
            backend.upload(hidden);
            nearRGB(
              center(await backend.capturePixels(8, 8)),
              expected,
              'Zero bone reveals environment',
            );
          } finally {
            backend.dispose();
            backend.dispose();
          }

          const palette = {
            width: 4,
            height: 2,
            pixels: Float32Array.from(
              Array.from({ length: 2 }, () => [1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1]).flat(),
            ),
          };
          const sheet = await create(document.createElement('canvas'), { environmentMap: palette });
          try {
            sheet.upload(empty);
            sheet.render(frame);
            nearRGB(
              center(await sheet.capturePixels(8, 8)),
              [0, 0, mappedByte(1)],
              'Directional +Z background',
            );
            const grazing = { ...frame, cameraPosition: [2, 0, -1] };
            const sharpAndRough = [];
            for (const glossiness of [1, 0.4]) {
              sheet.upload(geometry({ ...base, reflectivity: 1, glossiness }));
              sheet.render(grazing);
              const mirror = center(await sheet.capturePixels(8, 8));
              sharpAndRough.push(mirror);
              const values = [];
              for (const reverse of [false, true]) {
                sheet.upload(geometry({ ...base, transmission: 1, ior: 4, glossiness }, reverse));
                sheet.render(grazing);
                values.push(center(await sheet.capturePixels(8, 8)));
              }
              check(
                values.some((v) => equal(v, mirror)),
                'Back-face TIR does not use rough reflected environment',
              );
              check(
                values.some((v) => !equal(v, mirror)),
                'Front-face refraction missing',
              );
            }
            check(
              !equal(sharpAndRough[0], sharpAndRough[1]),
              'GPU roughness ignores the convolved levels',
            );
          } finally {
            sheet.dispose();
          }

          for (const demo of demos) {
            const decoded = decodeRadianceHDR(new Uint8Array(demo.hdr));
            check(decoded.ok, 'HDR decode');
            const backend = await create(document.createElement('canvas'), {
              environmentMap: decoded.value,
            });
            const view = createModeler({ backend });
            try {
              check(view.compile(demo.source).ok, `Raster demo ${demo.name} compile`);
              const pixels = await backend.capturePixels(128, 128);
              check(
                pixels.some((v, i) => i % 4 !== 3 && v > 100),
                'Empty mapped demo image',
              );
              check(equal(pixels, await backend.capturePixels(128, 128)), 'Demo repeat mismatch');
              screenshots.push({ name: demo.name, pixels: Array.from(pixels) });
            } finally {
              view.dispose();
            }
          }
          const dark = await create(document.createElement('canvas'), {
            environmentMap: { ...uniform, intensity: 0 },
          });
          try {
            dark.upload(geometry());
            dark.render(frame);
            check(
              (await dark.capturePixels(8, 8)).every((v, i) => (i % 4 === 3 ? v === 255 : v === 0)),
              'Intensity zero not black',
            );
            const device = devices.at(-1);
            device.destroy();
            await device.lost;
            await Promise.resolve();
            check(!dark.isAvailable(), 'Device loss ignored');
          } finally {
            dark.dispose();
          }
          const originalPipeline = GPUDevice.prototype.createRenderPipelineAsync;
          GPUDevice.prototype.createRenderPipelineAsync = async () => {
            throw Error('Injected mapped initialization failure');
          };
          try {
            let failed = false;
            try {
              await create(document.createElement('canvas'), { environmentMap: uniform });
            } catch {
              failed = true;
            }
            check(failed, 'Initialization did not fail');
          } finally {
            GPUDevice.prototype.createRenderPipelineAsync = originalPipeline;
          }
          check(
            textureRecords.length > 0 && textureRecords.every((r) => r.destroys === 1),
            `Environment ownership: ${textureRecords.map((r) => r.destroys)}`,
          );
          check(gpuErrors.length === 0, gpuErrors.join('\n'));
        } finally {
          GPUDevice.prototype.createTexture = oldTexture;
          GPUAdapter.prototype.requestDevice = oldDevice;
        }
        window.rasterEnvironmentScreenshots = screenshots;
        return `PASS WebGPU raster environments: no-map baseline, mapped material/background oracles, TIR, snapshots/capture/rejection, ${demos.length} demos, ${textureRecords.length} textures freed once`;
      }, demos),
    );
    const screenshots = await page.evaluate(() => window.rasterEnvironmentScreenshots);
    for (const shot of screenshots) {
      await page.evaluate(({ pixels }) => {
        document.body.replaceChildren();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 128;
        canvas
          .getContext('2d')
          .putImageData(new ImageData(new Uint8ClampedArray(pixels), 128, 128), 0, 0);
        document.body.appendChild(canvas);
      }, shot);
      await page.locator('canvas').screenshot({ path: `/tmp/webgpu-ibl-${shot.name}.png` });
    }
    if (errors.length) throw Error(errors.join('\n'));
    await page.close();
  });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await checkEnvironments();
