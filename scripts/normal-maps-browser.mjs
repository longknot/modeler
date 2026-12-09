import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
    else if (m.text().startsWith('NORMAL_MAP ')) console.log(m.text());
  });
  await page.goto(url);
  console.log(
    await page.evaluate(async () => {
      const { createWebGPUPathTracerBackend: create } = await import(
        '/src/render/pathtracer/backend.ts'
      );
      const check = (ok, message) => {
        if (!ok) throw Error(message);
      };
      const vp = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      const p = [
        -3, -3, 0, 1, 3, -3, 0, 1, 0, 3, 0, 1, -1000, -1000, -2, 1, 1000, -1000, -2, 1, 1000, 1000,
        -2, 1, -1000, -1000, -2, 1, 1000, 1000, -2, 1, -1000, 1000, -2, 1,
      ];
      const geometry = {
        positions: Float32Array.from(p),
        normals: Float32Array.from([
          ...Array(3).fill([0, 0, -1]).flat(),
          ...Array(6).fill([0, 0, 1]).flat(),
        ]),
        colors: new Float32Array(36).fill(1),
        weights: new Float32Array(36),
        bones: new Uint16Array(9),
      };
      geometry.colors.fill(0.5, 0, 12);
      const frame = {
        viewProjection: vp,
        lights: [{ position: [0, 0, -1], color: [5, 3, 1], radius: 0 }],
      };
      const backends = [];
      const make = async (mode, resolution, isolate = true) => {
        const b = await create(document.createElement('canvas'), {
          captureSamples: 16,
          maxSurfaceInteractions: 2,
          features: ['shadows'],
          indirectLighting: { mode, ...(resolution ? { resolution } : {}), isolate },
        });
        backends.push(b);
        b.upload(geometry);
        b.render(frame);
        return b;
      };
      const baseline = await make('stochastic');
      const reference = await baseline.capturePixels(8, 8);
      check(
        reference.some((v, i) => i % 4 !== 3 && v > 30),
        'Reference indirect illumination is black',
      );
      check(baseline.getIndirectLightingStats().builds === 0, 'Stochastic mode built maps');
      for (const resolution of [4, 8]) {
        const b = await make('bvh-normal-maps', resolution);
        const image = await b.capturePixels(8, 8);
        check(
          image.every((v, i) => Math.abs(v - reference[i]) <= 1),
          'Flat-patch normalization/material/throughput differs from exact reference',
        );
        const stats = b.getIndirectLightingStats();
        check(
          stats.clusters === 1 &&
            stats.occupiedBins === 2 &&
            stats.cacheBytes === 240 &&
            stats.builds === 1,
          'Wrong summary stats',
        );
        b.render({ ...frame, lights: [{ ...frame.lights[0], color: [2, 2, 2], radius: 0.1 }] });
        const moved = vp.slice();
        moved[12] = 0.1;
        b.render({ ...frame, viewProjection: moved });
        check(
          b.getIndirectLightingStats().builds === 1,
          'Light/camera edits rebuilt material summaries',
        );
        b.render(frame);
        const pending = b.capturePixels(8, 8);
        const bone = vp.slice();
        bone[12] = 0.2;
        b.render({ ...frame, bones: [bone] });
        check(b.getIndirectLightingStats().builds === 2, 'Pose failed to rebuild');
        check(
          (await pending).join(',') === image.join(','),
          'In-flight capture lost cache snapshot',
        );
        const before = await b.capturePixels(8, 8);
        let rejected = false;
        try {
          b.render({ ...frame, lights: [{ ...frame.lights[0], radius: -1 }] });
        } catch (e) {
          rejected = e.code === 'RND-E008';
        }
        check(
          rejected && b.getIndirectLightingStats().builds === 2,
          'Invalid update changed cache',
        );
        check(
          (await b.capturePixels(8, 8)).join(',') === before.join(','),
          'Rejected frame damaged accepted image',
        );
        const changed = { ...geometry, colors: new Float32Array(36) };
        b.upload(changed);
        b.render(frame);
        const dark = await b.capturePixels(8, 8);
        check(
          dark.every((v, i) => i % 4 === 3 || v === 0),
          'Black occupied bins must be black',
        );
        check(
          b.getIndirectLightingStats().builds === 4,
          'Geometry and restored pose should rebuild summaries',
        );

        const points = geometry.positions.slice();
        points[33] = 5000;
        const colored = { ...geometry, positions: points, colors: new Float32Array(36) };
        colored.colors.fill(0.5, 0, 12);
        for (let v = 3; v < 6; v++) colored.colors[v * 4] = 1;
        for (let v = 6; v < 9; v++) colored.colors[v * 4 + 2] = 1;
        const white = { ...frame, lights: [{ ...frame.lights[0], color: [5, 5, 5] }] };
        b.upload(colored);
        b.render(white);
        baseline.upload(colored);
        baseline.render(white);
        const start = performance.now();
        const averaged = await b.capturePixels(8, 8);
        const mapMs = performance.now() - start;
        const exactStart = performance.now();
        const ordinary = await baseline.capturePixels(8, 8);
        const exactMs = performance.now() - exactStart;
        const linear = (v) => {
          const c = v / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        };
        const encode = (v) => {
          const c = 1 - Math.exp(-v);
          return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
        };
        let changedPixels = 0;
        for (let i = 0; i < averaged.length; i += 4) {
          const red = -Math.log(1 - linear(averaged[i]));
          check(
            Math.abs(averaged[i + 2] - encode(3 * red)) <= 2,
            'Unequal-area bin RGB does not match1:3 projected color mass',
          );
          check(averaged[i + 1] === 0, 'Unexpected green in area-weighted material');
          if (
            Math.abs(averaged[i] - ordinary[i]) > 3 ||
            Math.abs(averaged[i + 2] - ordinary[i + 2]) > 3
          )
            changedPixels++;
        }
        check(changedPixels > 10, 'Main shader did not consume cluster averages');
        console.log(
          `NORMAL_MAP ${JSON.stringify({ resolution, mapMs, exactMs, stats: b.getIndirectLightingStats() })}`,
        );
      }
      const one = await create(document.createElement('canvas'), {
        captureSamples: 8,
        maxSurfaceInteractions: 1,
        indirectLighting: { mode: 'bvh-normal-maps', isolate: true },
      });
      backends.push(one);
      one.upload(geometry);
      one.render(frame);
      check(
        (await one.capturePixels(8, 8)).every((v, i) => i % 4 === 3 || v === 0),
        'Isolation leaked primary lighting',
      );
      const material = {
        model: 'surface-v1',
        baseColor: [0.8, 0.4, 0.2],
        emission: [0, 0, 0],
        reflectivity: 1,
        metallicity: 0,
        transmission: 0,
        glossiness: 1,
        ior: 1.5,
      };
      const reflective = {
        ...geometry,
        materials: [material],
        materialIds: new Uint32Array([0, 0, 0]),
      };
      const a = await make('stochastic', undefined, false);
      const b = await make('bvh-normal-maps', 8, false);
      a.upload(reflective);
      b.upload(reflective);
      a.render(frame);
      b.render(frame);
      check(
        (await a.capturePixels(8, 8)).join(',') === (await b.capturePixels(8, 8)).join(','),
        'Mirror fallback changed transport',
      );
      check(b.getIndirectLightingStats().clusters === 0, 'Reflective material summarized');
      for (const b of backends) b.dispose();
      const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
      const adapter = await navigator.gpu.requestAdapter();
      const device = await adapter.requestDevice();
      const module = device.createShaderModule({
        code: `${TRACE_SHADER}
@compute @workgroup_size(1) fn summaryProbe(){
 let surface=Surface(vec3<f32>(0),vec3<f32>(0,0,1),vec3<f32>(0,0,1),vec3<f32>(0.1),true,0u);
 accumulation[0]=cachedLighting(surface,0u,vec3<f32>(0,0,1),0u,1u);
 accumulation[1]=cachedLighting(surface,0u,vec3<f32>(1,0,0),0u,1u);
 accumulation[2]=cachedLighting(surface,1u,vec3<f32>(0,0,1),0u,1u);
}`,
      });
      const pipeline = await device.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'summaryProbe' },
      });
      const owned = [];
      const buffer = (data, usage) => {
        const b = device.createBuffer({ size: Math.max(144, data.byteLength), usage: usage | 8 });
        device.queue.writeBuffer(b, 0, data);
        owned.push(b);
        return b;
      };
      const state = new Float32Array(72);
      state[34] = 1;
      state.set([Math.PI, Math.PI, Math.PI], 48);
      state[67] = 1;
      const cache = Float32Array.from([
        2, 2, 0, 0, 6, 2, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, -1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0.25,
        0.5, 0.75, 0, 0, 0, -1, 1, 0, 0, 0, 0,
      ]);
      const dummy = buffer(new Uint32Array(36), 128);
      const out = buffer(new Float32Array(12), 128 | 4);
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: dummy } },
          { binding: 1, resource: { buffer: out } },
          { binding: 3, resource: { buffer: buffer(state, 64) } },
          { binding: 4, resource: { buffer: dummy } },
          { binding: 5, resource: { buffer: dummy } },
          { binding: 6, resource: { buffer: dummy } },
          { binding: 9, resource: { buffer: buffer(cache, 128) } },
        ],
      });
      const read = device.createBuffer({ size: 48, usage: 1 | 8 });
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(out, 0, read, 0, 48);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(1);
      const vector = Array.from(new Float32Array(read.getMappedRange()));
      const expected = [0, 0, 0, 1, 0, 0, 0, 0, 0.25, 0.5, 0.75, 1];
      check(
        vector.every((v, i) => Math.abs(v - expected[i]) < 1e-5),
        'Black-valid/Z-fallback/material GPU vectors',
      );
      read.unmap();
      read.destroy();
      for (const b of owned) b.destroy();
      device.destroy();
      return 'PASS normal maps exact-patch/GPU isolation/cache lifecycle/fallback';
    }),
  );
});
