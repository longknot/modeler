import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 600));
  });
  await page.route('**/__shadows__', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto(new URL('/__shadows__', url).href);
  await page.evaluate(async () => {
    const { createWebGPUBackend, createWebGL2Backend } = await import('/src/render/index.ts');
    const check = (v, m) => {
      if (!v) throw Error(m);
    };
    const identity = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    const frame = {
      viewProjection: Float32Array.of(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1),
      bones: [identity, identity],
      cameraPosition: [0, 3, 0],
      lights: [{ position: [0.8, 1, 0], color: [0.65, 0.65, 0.65], radius: 0.12 }],
    };
    function panel(w, y, bone) {
      const positions = new Float32Array(
        [
          [-w, -w],
          [w, -w],
          [w, w],
          [-w, -w],
          [w, w],
          [-w, w],
        ].flatMap(([x, z]) => [x, y, z, 1]),
      );
      return {
        positions,
        normals: Float32Array.from({ length: 18 }, (_, i) => +(i % 3 === 1)),
        weights: new Float32Array(24),
        colors: new Float32Array(24).fill(0.8),
        bones: new Uint16Array(6).fill(bone),
      };
    }
    const floor = panel(1, 0, 0);
    const box = panel(0.2, 0.4, 1);
    const empty = Object.fromEntries(
      Object.entries(floor).map(([key, data]) => [key, data.slice(0, 0)]),
    );
    for (const [name, create] of [
      ['gl', createWebGL2Backend],
      ['gpu', createWebGPUBackend],
    ]) {
      for (const mode of ['contact', 'pcss']) {
        const canvas = document.createElement('canvas');
        const backend = await create(canvas, { shadows: { mode, resolution: 256, strength: 1 } });
        check(
          backend.getCapabilities().enabledFeatures.includes('shadows'),
          `${name} missing feature`,
        );
        backend.resize(128, 128, 1);
        const capture = async (f) => {
          backend.render(f);
          return backend.capturePixels(128, 128);
        };
        const pixel = (data, x) => data[4 * (64 * 128 + Math.floor(64 * (x + 1)))];
        backend.upload(floor);
        const clear = await capture(frame);
        backend.uploadParts([floor, box]);
        const shadow = await capture(frame);
        const x = mode === 'contact' ? -0.24 : -0.52;
        const delta = pixel(clear, x) - pixel(shadow, x);
        check(
          delta > 8,
          `${name} ${mode} insufficient occlusion ${delta} clear ${pixel(clear, x)} shadow ${pixel(shadow, x)}`,
        );
        check(
          Math.abs(pixel(clear, 0.85) - pixel(shadow, 0.85)) <= 2,
          `${name} exposed area darkened`,
        );
        const moved = identity.slice();
        moved[12] = 0.7;
        const after = await capture({ ...frame, bones: [identity, moved] });
        check(pixel(after, x) > pixel(shadow, x) + 6, `${name} stale map`);
        const repeat = await capture(frame);
        check(
          shadow.every((v, i) => repeat[i] === v),
          `${name} non-deterministic seek`,
        );
        if (mode === 'pcss') {
          const point = { ...frame.lights[0], radius: 0 };
          const hard = await capture({ ...frame, lights: [point] });
          const edge = Array.from({ length: 41 }, (_, i) => -0.98 + i * 0.015);
          check(
            edge.some((v) => pixel(shadow, v) > pixel(hard, v) + 6),
            `${name} expected penumbra inside point shadow`,
          );
          check(
            edge.some((v) => pixel(shadow, v) < pixel(hard, v) - 6),
            `${name} expected penumbra outside point shadow`,
          );
          const dual = await capture({
            ...frame,
            lights: [
              { ...point, color: [0.65, 0, 0] },
              { ...point, color: [0, 0.65, 0], position: [-0.8, 1, 0] },
            ],
          });
          const index = 4 * (64 * 128 + 30);
          check(dual[index + 1] > dual[index] + 40, `${name} fill light occluded by key map`);
          const none = await capture({ ...frame, lights: [] });
          check(pixel(none, -0.5) === pixel(none, 0.5), `${name} stale light occlusion`);
          // Rotate the rig and its inverse view together. The off-center blocker
          // checks orientation as well as which face receives its depth.
          const small = panel(0.13, 0.4, 1);
          for (let face = 0; face < 6; face++) {
            const pose = new Float32Array(16);
            const vp = new Float32Array(16);
            const axis = Math.floor(face / 2);
            const sign = face % 2 ? 1 : -1;
            const rotate = (p) => {
              const v = [0, 0, 0];
              v[axis] = sign * p[1];
              v[(axis + 1) % 3] = p[2];
              v[(axis + 2) % 3] = sign * p[0];
              return v;
            };
            for (let j = 0; j < 3; j++) {
              pose.set(rotate(identity.slice(4 * j, 4 * j + 3)), 4 * j);
              for (let k = 0; k < 3; k++)
                for (let i = 0; i < 4; i++)
                  vp[4 * k + i] += frame.viewProjection[4 * j + i] * pose[4 * j + k];
            }
            pose[15] = vp[15] = 1;
            const rotated = {
              viewProjection: vp,
              bones: [pose, pose],
              cameraPosition: rotate(frame.cameraPosition),
              lights: [{ ...point, position: rotate([0.42, 1, 0.1]) }],
            };
            backend.upload(small);
            const target =
              name === 'gl' ? canvas.getContext('webgl2') : GPURenderPassEncoder.prototype;
            const method = name === 'gl' ? 'drawArrays' : 'draw';
            const draw = target[method];
            let submissions = 0;
            target[method] = function (...args) {
              if (
                name === 'gl'
                  ? target.getParameter(target.FRAMEBUFFER_BINDING)
                  : args.length === 4 && args[0] === 6
              )
                submissions++;
              return draw.apply(this, args);
            };
            try {
              backend.render(rotated);
            } finally {
              target[method] = draw;
            }
            check(submissions === 1, `${name} face ${face} submitted ${submissions} caster draws`);
            backend.uploadParts([floor, small]);
            const covered = await capture(rotated);
            backend.upload(floor);
            const exposed = await capture(rotated);
            check(
              pixel(exposed, -0.28) > pixel(covered, -0.28) + 30,
              `${name} face ${face} missed blocker`,
            );
          }
          backend.uploadParts([floor, box]);
          backend.render(frame);
        } else {
          const edge = [-0.25, -0.28, -0.35, -0.4, -0.5].map(
            (x) => pixel(clear, x) - pixel(shadow, x),
          );
          check(new Set(edge).size >= 3, `${name} missing soft transition`);
        }
        if (name === 'gl') {
          const loss = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
          const wait = (event) =>
            new Promise((resolve) => canvas.addEventListener(event, resolve, { once: true }));
          const lost = wait('webglcontextlost');
          loss.loseContext();
          await lost;
          check(!backend.isAvailable(), 'lost WebGL2 still available');
          const restored = wait('webglcontextrestored');
          await new Promise((resolve) => setTimeout(resolve, 80));
          loss.restoreContext();
          await restored;
          const recovered = await capture(frame);
          check(
            shadow.every((v, i) => recovered[i] === v),
            'incorrect shadow after restoration',
          );
        }
        if (name === 'gl') {
          const gl = canvas.getContext('webgl2');
          const read = () => {
            const rgba = new Uint8Array(4);
            gl.readPixels(64, 64, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
            return rgba[0];
          };
          backend.render(frame);
          check(read() > 0, 'expected geometry before clearing preview');
          backend.upload(empty);
          backend.render(frame);
          check(read() === 0, 'stale preview after removing all geometry');
        } else backend.upload(empty);
        check(pixel(await capture(frame), 0) === 0, 'stale capture after removing all geometry');
        backend.dispose();
        check(!backend.isAvailable(), `${name} disposal`);
      }
    }
    const { createModeler, createModelerAsync } = await import('/src/index.ts');
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    const allocated = [];
    const allocate = gl.texStorage3D.bind(gl);
    // Leave an error queued as well as an incomplete framebuffer.
    gl.texStorage3D = (...args) => {
      gl.texStorage3D = allocate;
      args[3] = -1;
      allocate(...args);
    };
    let failure;
    try {
      createWebGL2Backend(canvas, { shadows: { resolution: 128 } }).dispose();
    } catch (error) {
      failure = error;
    }
    check(failure?.code === 'RND-E003', 'expected shadow allocation failure');
    createWebGL2Backend(canvas).dispose();
    gl.texStorage3D = (...args) => {
      allocated.push(args[3]);
      allocate(...args);
    };
    const ordinary = createModeler({ element: canvas });
    ordinary.dispose();
    check(!allocated.length, 'default profile allocated maps');
    const view = createModeler({ element: canvas, shadows: { resolution: 128 } });
    check(allocated[0] === 128, 'missing sync contact map');
    view.dispose();
    allocated.length = 0;
    Object.defineProperty(navigator, 'gpu', {
      configurable: true,
      value: { requestAdapter: async () => null },
    });
    const shadows = { resolution: 256 };
    const pending = createModelerAsync({ element: canvas, shadows });
    shadows.resolution = 512;
    const fallback = await pending;
    check(
      fallback.technology === 'webgl2' && allocated[0] === 256,
      'fallback lost profile snapshot',
    );
    fallback.dispose();
  });
  console.log('PASS native raster shadow maps');
});
