import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  await page.route('**/tints.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  );
  await page.goto(new URL('/tints.html', url).href);
  console.log(
    await page.evaluate(async () => {
      const { createWebGL2Backend, createWebGPUBackend, createWebGPUPathTracerBackend } =
        await import('/src/render/index.ts');
      const { attributeBoneTable } = await import('/src/render/pathtracer/bone-table.ts');
      const { packScene } = await import('/src/render/pathtracer/scene.ts');
      const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
      const { tintColor } = await import('/src/render/color-tints.ts');
      const check = (v, m) => {
        if (!v) throw Error(m);
      };
      const close = (actual, expected, tolerance = 0.00001) =>
        actual.forEach((v, i) =>
          check(Math.abs(v - expected[i]) <= tolerance, `color[${i}] ${v} expected ${expected[i]}`),
        );
      const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      const geometry = (h = 0, l = 0) => ({
        positions: new Float32Array([-1, -1, 0, 1, 3, -1, 0, 1, -1, 3, 0, 1]),
        normals: new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1]),
        colors: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
        weights: new Float32Array([0.2, 0.3, h, l, 0.8, 0.7, h, l, 4, -5, h, l]),
        bones: new Uint16Array(3),
      });
      const frame = {
        viewProjection: identity,
        bones: [identity],
        cameraPosition: [0, 0, -3],
        lights: [],
      };
      for (const create of [createWebGL2Backend, createWebGPUBackend]) {
        const backend = await create(document.createElement('canvas'));
        console.log('native tint probe backend', backend.getCapabilities().technology);
        backend.resize(32, 32, 1);
        const capture = async (g) => {
          backend.upload(g);
          backend.render(frame);
          return backend.capturePixels(32, 32);
        };
        const green = await capture(geometry(1 / 3));
        close(Array.from(green.slice((16 * 32 + 16) * 4, (16 * 32 + 16) * 4 + 3)), [0, 38, 0], 1);
        const neutral = await capture(geometry());
        close(Array.from(neutral.slice((16 * 32 + 16) * 4, (16 * 32 + 16) * 4 + 3)), [38, 0, 0], 1);
        const white = await capture(geometry(0.7, 1));
        close(Array.from(white.slice((16 * 32 + 16) * 4, (16 * 32 + 16) * 4 + 3)), [38, 38, 38], 1);
        // Nonuniform attributes: verify interpolate-then-tint at the fragment center.
        const g = geometry();
        g.colors.set([1, 0, 0, 0, 0.2, 0.4, 0.6, 0, 0.8, 0.2, 0.1, 0]);
        g.weights.set([0, 0, -0.2, -0.5, 0, 0, 0.5, 1, 0, 0, 0.1, 0.3]);
        const x = (16.5 / 32) * 2 - 1;
        const y = 1 - (16.5 / 32) * 2;
        const b = (x + 1) / 4;
        const c = (y + 1) / 4;
        const a = 1 - b - c;
        const rgb = [0, 1, 2].map(
          (k) => g.colors[k] * a + g.colors[4 + k] * b + g.colors[8 + k] * c,
        );
        const hl = [2, 3].map(
          (k) => g.weights[k] * a + g.weights[4 + k] * b + g.weights[8 + k] * c,
        );
        const expected = tintColor(rgb, ...hl).map((v) => Math.round(v * 0.15 * 255));
        const pixels = await capture(g);
        close(Array.from(pixels.slice((16 * 32 + 16) * 4, (16 * 32 + 16) * 4 + 3)), expected, 1);
        for (const [rgb, h, l] of [
          [[1e-9, 2e-9, 3e-9], 1 / 3, 0.5],
          [[1, 1, Math.fround(0.99999994)], 1 / 3, -0.5],
          [[1 - 2 ** -24, 1 - 2 ** -23, 1 - 2 ** -23], 1 / 3, -0.5],
        ]) {
          const g = geometry(h, l);
          for (let v = 0; v < 3; v++) g.colors.set([...rgb, 0], v * 4);
          const pixels = await capture(g);
          const expected = tintColor(rgb, h, l).map((v) => Math.round(v * 0.15 * 255));
          console.log(
            'near-boundary tint',
            rgb,
            Array.from(pixels.slice((16 * 32 + 16) * 4, (16 * 32 + 16) * 4 + 3)),
            expected,
          );
          close(Array.from(pixels.slice((16 * 32 + 16) * 4, (16 * 32 + 16) * 4 + 3)), expected, 1);
        }
        backend.dispose();
      }
      // Production surfaceAt probe: tests packed interpolation, not just a copied helper.
      const device = await (await navigator.gpu.requestAdapter()).requestDevice();
      const module = device.createShaderModule({
        code: `${TRACE_SHADER}\n@compute @workgroup_size(1) fn tintProbe(){let s=surfaceAt(Hit(.5,0u,vec2<f32>(.25,.5)),vec3<f32>(0,0,-1),vec3<f32>(0,0,1));accumulation[0]=vec4<f32>(s.albedo,1);}`,
      });
      const pipeline = await device.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'tintProbe' },
      });
      const probe = async (g) => {
        const scene = packScene(g);
        const state = new Float32Array(72);
        new Uint32Array(state.buffer).set([Math.max(1, scene.attributes.length / 4), 1], 68);
        new Uint32Array(state.buffer)[26] = 1;
        const owned = [];
        const buffer = (data, usage) => {
          const b = device.createBuffer({ size: Math.max(16, data.byteLength), usage });
          owned.push(b);
          device.queue.writeBuffer(b, 0, data);
          return b;
        };
        const output = buffer(new Float32Array(4), 128 | 4 | 8);
        const read = device.createBuffer({ size: 16, usage: 1 | 8 });
        owned.push(read);
        const entries = [
          { binding: 0, resource: { buffer: buffer(scene.packed, 128 | 8) } },
          { binding: 1, resource: { buffer: output } },
          { binding: 3, resource: { buffer: buffer(state, 64 | 8) } },
          {
            binding: 6,
            resource: {
              buffer: buffer(
                attributeBoneTable(scene.attributes, { viewProjection: identity }, 1),
                128 | 8,
              ),
            },
          },
          { binding: 7, resource: { buffer: buffer(scene.shading, 128 | 8) } },
        ];
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(
          0,
          device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries }),
        );
        pass.dispatchWorkgroups(1);
        pass.end();
        encoder.copyBufferToBuffer(output, 0, read, 0, 16);
        device.queue.submit([encoder.finish()]);
        await read.mapAsync(1);
        const out = Array.from(new Float32Array(read.getMappedRange()).slice(0, 3));
        read.unmap();
        for (const b of owned) b.destroy();
        return out;
      };
      const varied = geometry();
      varied.colors.set([1, 0, 0, 0, 0.2, 0.4, 0.6, 0, 0.8, 0.2, 0.1, 0]);
      varied.weights.set([0, 0, -0.2, -0.5, 0, 0, 0.5, 1, 0, 0, 0.1, 0.3]);
      const rgb = [0, 1, 2].map(
        (k) => varied.colors[k] * 0.25 + varied.colors[4 + k] * 0.25 + varied.colors[8 + k] * 0.5,
      );
      const h = varied.weights[2] * 0.25 + varied.weights[6] * 0.25 + varied.weights[10] * 0.5;
      const l = varied.weights[3] * 0.25 + varied.weights[7] * 0.25 + varied.weights[11] * 0.5;
      close(await probe(varied), tintColor(rgb, h, l));
      for (const rgb of [
        [1e-9, 2e-9, 3e-9],
        [1, 1, Math.fround(0.99999994)],
      ]) {
        const g = geometry(1 / 3, 0.5);
        for (let v = 0; v < 3; v++) g.colors.set([...rgb, 0], v * 4);
        close(await probe(g), tintColor(rgb, 1 / 3, 0.5), 1e-6);
      }
      const material = {
        model: 'surface-v1',
        baseColor: [0.2, 0.4, 0.6],
        glossiness: 1,
        reflectivity: 0,
        metallicity: 0,
        transmission: 0,
        ior: 1.5,
        emission: [2, 3, 4],
      };
      close(
        await probe({ ...varied, materials: [material], materialIds: new Uint32Array([0]) }),
        material.baseColor,
      );
      const { createModeler } = await import('/src/index.ts');
      let ballGeometry;
      const view = createModeler({
        backend: {
          resize() {},
          upload(g) {
            ballGeometry = g;
          },
          render() {},
          isAvailable() {
            return true;
          },
          capturePixels: async () => new Uint8Array(),
          dispose() {},
        },
      });
      check(
        view.compile('startshape S\nrule S {R 1 H .3333333333333333 BALL {s .5}}').ok,
        'BALL compiles',
      );
      close(await probe(ballGeometry), [0, 1, 0]);
      view.dispose();
      device.destroy();
      // Real tracing capture: accepted tint snapshots and map/photon lifecycle.
      const tracer = await createWebGPUPathTracerBackend(document.createElement('canvas'), {
        captureSamples: 2,
        maxSurfaceInteractions: 2,
        environment: [1, 1, 1],
        indirectLighting: { mode: 'bvh-normal-maps', resolution: 8 },
        photonMapping: { mode: 'caustics', photons: 256, radius: 0.2, maxReflections: 1 },
      });
      tracer.resize(24, 24, 1);
      const g = geometry(1 / 3);
      tracer.upload(g);
      tracer.render(frame);
      const first = await tracer.capturePixels(24, 24);
      const maps = tracer.getIndirectLightingStats().builds;
      const photons = tracer.getPhotonMappingStats().builds;
      g.weights.fill(0);
      const retained = await tracer.capturePixels(24, 24);
      check(first.join() === retained.join(), 'Caller mutation cannot change accepted capture');
      tracer.upload(g);
      tracer.render(frame);
      const changed = await tracer.capturePixels(24, 24);
      check(first.join() !== changed.join(), 'Weight-only upload changes capture');
      check(tracer.getIndirectLightingStats().builds > maps, 'Weight update rebuilds maps');
      check(tracer.getPhotonMappingStats().builds > photons, 'Weight update rebuilds photon input');
      const center = (12 * 24 + 12) * 4;
      check(
        first[center + 1] > first[center] && changed[center] > changed[center + 1],
        'Native tracer H changes red to green',
      );
      tracer.dispose();
      return 'PASS native tints [RND-R089] [RND-R090] [RND-R091]: GL/WGSL vectors and nonuniform interpolation, material bypass, snapshots, map/photon invalidation';
    }),
  );
  await page.close();
});
