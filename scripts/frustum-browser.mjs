// Optional integration benchmark. Pass the playground's public/samples folder.
// Compare against full draws by alternating two identical bone matrices so
// that every block is mixed, while the actual vertex transforms stay identical.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';

const root = process.argv[2];
if (!root) throw Error('Usage: node scripts/frustum-browser.mjs <path-to-public/samples>');
const maps = join(root, 'sci-fi/halcyon/maps');
const images = {};
for (const file of await readdir(maps)) {
  if (file.endsWith('.jpg'))
    images[file.slice(0, -4)] = (await readFile(join(maps, file))).toString('base64');
}

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  await page.route('**/__culling__', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto(new URL('/__culling__', url).href);
  page.on('console', (message) => console.log(message.text().slice(0, 300)));
  await page.evaluate(
    async ({ oak, station, maps }) => {
      const { createWebGPUBackend, createWebGL2Backend } = await import('/src/render/index.ts');
      const { compileGeometry } = await import('/src/index.ts');
      const { multiplyMat4, lookAt, perspective } = await import('/src/camera/index.ts');
      const { visibility } = await import('/src/render/frustum.ts');
      const { textureDrawRuns } = await import('/src/render/texture-images.ts');
      const images = {};
      for (const [name, data] of Object.entries(maps)) {
        const bitmap = await createImageBitmap(
          new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }),
        );
        const { width, height } = bitmap;
        const ctx = new OffscreenCanvas(width, height).getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        images[name] = {
          width,
          height,
          data: new Uint8Array(ctx.getImageData(0, 0, width, height).data.buffer),
        };
        bitmap.close();
      }
      const I = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
      const radians = Math.PI / 180;
      const cases = [
        ['Promenade', 3.25, 6.02, 165, 3],
        ['Observatory', -0.35, -7.5, 142, -3],
        ['Transit', -3.5, -5.7, 4, 0],
      ].map(([label, X, Z, Heading, Pitch]) => {
        const a = Heading * radians;
        const eye = [X * 0.24, 1.6 * 0.24, Z * 0.24];
        return {
          label,
          eye,
          target: [eye[0] + Math.sin(a), eye[1] - Math.tan(Pitch * radians), eye[2] + Math.cos(a)],
          fov: 70,
          params: { X, Z, Heading, Pitch },
        };
      });
      cases.push(
        { label: 'Oak full', eye: [3.8, 6.9, 21.8], target: [-0.42, 5.23, 0], fov: 40 },
        { label: 'Oak inside', eye: [0, 5, 0], target: [1, 6, 0], fov: 70 },
      );
      const tree = compileGeometry(oak);
      for (const [name, create] of [
        ['gl', createWebGL2Backend],
        ['gpu', createWebGPUBackend],
      ]) {
        const backend = await create(document.createElement('canvas'), {
          materialPreview: true,
          images,
        });
        backend.resize(480, 270, 1);
        for (const { label, eye, target, fov, params } of cases) {
          const result = params ? compileGeometry(station, { params }) : tree;
          if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
          const g = result.geometry;
          if (g.bones.some((v) => v !== 0)) throw Error('Benchmark requires baked geometry');
          const p = multiplyMat4(
            perspective(fov * radians, 16 / 9, 0.01, 20000),
            lookAt(eye, target, [0, 1, 0]),
          );
          const f = {
            viewProjection: p,
            bones: [I, I],
            cameraPosition: eye,
            lights: [{ position: [-10, 15, 12], color: [0.9, 0.8, 0.7] }],
          };
          const runs = textureDrawRuns(g, images, name === 'gl' ? 'preview' : 'webgpu');
          const query = visibility(g, runs);
          const subset = query(p, f.bones);
          const vertices = subset.reduce((s, r) => s + r.count, 0);
          for (let i = 0; i < 30; i++) query(p, f.bones);
          const start = performance.now();
          for (let i = 0; i < 200; i++) query(p, f.bones);
          const ms = (performance.now() - start) / 200;
          async function render(geometry) {
            backend.upload(geometry);
            backend.render(f);
            return backend.capturePixels(480, 270);
          }
          const pixels = await render(g);
          const reference = await render({ ...g, bones: g.bones.map((_, i) => i % 2) });
          const diff = pixels.reduce((sum, c, i) => sum + Number(c !== reference[i]), 0);
          console.log(
            name,
            label,
            'draws',
            runs.length,
            '->',
            subset.length,
            'triangles',
            g.bones.length / 3,
            '->',
            vertices / 3,
            'visibility ms',
            ms.toFixed(3),
            'different bytes',
            diff,
          );
          if (diff || !pixels.some((v, i) => i % 4 !== 3 && v > 0))
            throw Error('Pixel mismatch or blank capture');
        }
        backend.dispose();
      }
    },
    {
      oak: await readFile(join(root, 'nature/field-oak.mdg'), 'utf8'),
      station: await readFile(join(root, 'sci-fi/halcyon.mdg'), 'utf8'),
      maps: images,
    },
  );
});
