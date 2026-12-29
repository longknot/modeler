import { readFileSync } from 'node:fs';
import { withBrowser } from '../webgpu-pathtracer/browser-harness.mjs';
const source = readFileSync(
  process.argv[2] ?? '../third-party/chatgpt/games/Foundry-Game/arena.mdg',
  'utf8',
);
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  await page.route('**/__arena__', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  );
  await page.goto(new URL('/__arena__', url).href);
  const rows = await page.evaluate(async (mdg) => {
    const { createModeler } = await import('/src/index.ts');
    const { createWebGL2Backend } = await import('/src/render/index.ts');
    const { visibility } = await import('/src/render/frustum.ts');
    const { textureDrawRuns } = await import('/src/render/texture-images.ts');
    const width = 512;
    const height = 288;
    const poses = [
      [0, -13.15, 0, 0],
      [1, -11.8, 12, -4],
      [-8, -7, 65, 6],
      [3, 4, -140, 12],
      [0, 11, 180, -6],
      [10, 1, -80, 2],
    ];
    const rows = [];
    for (const reflective of [false, true]) {
      const refs = [];
      for (const mode of ['original', 'sort', 'table', 'vertex', 'coalesce']) {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
        let draws = 0;
        let triangles = 0;
        const draw = gl.drawArrays.bind(gl);
        gl.drawArrays = (type, first, count) => {
          draws++;
          triangles += count / 3;
          draw(type, first, count);
        };
        // This untextured fixture has no surface hook. Borrow the unused U
        // coordinate for the experiment, retaining original geometry order.
        if (mode !== 'original' && mode !== 'sort') {
          const shader = gl.shaderSource.bind(gl);
          gl.shaderSource = (handle, sourceText) => {
            let s = sourceText;
            if (s.includes('in vec4 aWeight;'))
              s = s
                .replace('in vec4 aWeight;', 'in vec4 aWeight; flat out int slot;')
                .replace('vWeight = aWeight;', 'vWeight = aWeight; slot=int(aWeight.x);');
            if (s.includes('uniform vec4 uEmissionMetal;'))
              s = s.replace(
                'uniform vec4 uSurface;',
                `uniform vec4 uSurface;
 flat in int slot;
 uniform vec4 palette[48];
 #define uBaseColor (slot==0?uBaseColor:palette[slot*3].rgb)
 #define uEmissionMetal (slot==0?uEmissionMetal:palette[slot*3+1])
 #define uSurface (slot==0?uSurface:palette[slot*3+2])`,
              );
            if (mode === 'vertex' || mode === 'coalesce') {
              s = s
                .replace(
                  'flat out int slot;',
                  'flat out int slot; uniform vec4 palette[48]; flat out vec4 paint[3];',
                )
                .replace(
                  'slot=int(aWeight.x);',
                  'slot=int(aWeight.x);for(int i=0;i<3;i++)paint[i]=palette[slot*3+i];',
                )
                .replace(
                  'flat in int slot;\n uniform vec4 palette[48];',
                  'flat in int slot; flat in vec4 paint[3];',
                )
                .replace('palette[slot*3]', 'paint[0]')
                .replace('palette[slot*3+1]', 'paint[1]')
                .replace('palette[slot*3+2]', 'paint[2]');
            }
            shader(handle, s);
          };
        }
        const backend = createWebGL2Backend(canvas, {
          materialPreview: true,
          images: {},
          ...(reflective
            ? { planarReflection: { resolutionScale: 0.5, roughness: 0.27, strength: 0.46 } }
            : {}),
        });
        const upload = backend.upload.bind(backend);
        backend.upload = (g) => {
          const ids = g.materialIds;
          if (
            !ids ||
            g.materials.length > 16 ||
            g.materials.some((m) => m.texture) ||
            ids.some((id) => id >= g.materials.length)
          )
            throw Error('Requires up to 16 untextured surfaces');
          if (mode === 'sort') {
            const order = Array.from(ids.keys()).sort((a, b) => ids[a] - ids[b]);
            const sorted = { ...g };
            for (const key of [
              'positions',
              'normals',
              'weights',
              'colors',
              'bones',
              'materialIds',
            ]) {
              const data = g[key];
              const stride = data.length / order.length;
              const out = data.slice();
              for (const [i, t] of order.entries())
                out.set(data.subarray(t * stride, (t + 1) * stride), i * stride);
              sorted[key] = out;
            }
            return upload(sorted);
          }
          if (mode !== 'original' && mode !== 'sort') {
            const weights = g.weights.slice();
            for (const [i, id] of ids.entries())
              for (let j = 0; j < 3; j++) weights[i * 12 + 4 * j] = id;
            const palette = new Float32Array(16 * 12);
            g.materials.forEach((m, i) =>
              palette.set(
                [
                  ...m.baseColor,
                  0,
                  ...m.emission,
                  m.metallicity,
                  m.glossiness,
                  m.transmission,
                  m.ior,
                  m.reflectivity,
                ],
                i * 12,
              ),
            );
            upload({ ...g, weights, materialIds: new Uint32Array(ids.length) });
            if (mode === 'coalesce') {
              const cull = visibility(g, textureDrawRuns(g, {}, 'preview'));
              // Retain original visibility blocks. Only join consecutive visible ranges.
              const first = backend.visible(null, undefined)[0];
              backend.visible = (projection, bones) => {
                const out = [];
                for (const run of cull(projection, bones)) {
                  const last = out.at(-1);
                  if (last && last.first + last.count === run.first) last.count += run.count;
                  else out.push({ ...first, first: run.first, count: run.count });
                }
                return out;
              };
            }
            gl.useProgram(backend.program);
            const location = gl.getUniformLocation(backend.program, 'palette[0]');
            if (!location) throw Error('Missing palette');
            gl.uniform4fv(location, palette);
            return;
          }
          upload(g);
        };
        const view = createModeler({ backend });
        view.resize(width, height);
        const result = view.compile(mdg);
        if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
        view.setFov(62);
        const pixels = new Uint8Array(width * height * 4);
        const read = () => gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        read();
        const frames = [];
        for (let round = 0; round < 3; round++)
          for (const [i, [x, z, Heading, Pitch]] of poses.entries()) {
            draws = 0;
            triangles = 0;
            const t = performance.now();
            view.setLiveParams({ X: x * 0.27, Z: z * 0.27, Heading, Pitch });
            const submitted = performance.now();
            read();
            const done = performance.now();
            if (gl.getError() !== gl.NO_ERROR || !draws) throw Error('WebGL draw failed');
            if (!round) {
              if (mode === 'original') {
                if (new Set(pixels).size < 32) throw Error(`Blank reference at pose ${i}`);
                refs.push(pixels.slice());
              }
            } else {
              let changed = 0;
              let max = 0;
              for (let j = 0; j < pixels.length; j += 4) {
                const d = Math.max(
                  ...[0, 1, 2].map((k) => Math.abs(pixels[j + k] - refs[i][j + k])),
                );
                if (d) changed++;
                max = Math.max(max, d);
              }
              frames.push({
                draws,
                triangles,
                submit: submitted - t,
                read: done - t,
                changed,
                max,
              });
            }
          }
        const median = (key) => {
          const a = frames.map((f) => f[key]).sort((a, b) => a - b);
          return (a[5] + a[6]) / 2;
        };
        rows.push({
          reflective,
          mode,
          draws: median('draws'),
          triangles: median('triangles'),
          submit: median('submit'),
          read: median('read'),
          changed: Math.max(...frames.map((f) => f.changed)),
          max: Math.max(...frames.map((f) => f.max)),
        });
        view.dispose();
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    }
    return rows;
  }, source);
  console.table(rows);
  await page.close();
});
