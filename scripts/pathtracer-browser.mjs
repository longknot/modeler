import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const p = await browser.newPage();
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
  });
  await p.goto(url);
  console.log(
    await p.evaluate(async () => {
      const { createWebGPUPathTracerBackend: create } = await import(
        '/src/render/pathtracer/backend.ts'
      );
      const { buildGeometry } = await import('/src/geometry/index.ts');
      const check = (ok, message) => {
        if (!ok) throw Error(message);
      };
      const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
      const adapter = await navigator.gpu.requestAdapter();
      const device = await adapter.requestDevice();
      const module = device.createShaderModule({
        code: `${TRACE_SHADER}\n@compute @workgroup_size(1) fn hashProbe(){ accumulation[0]=vec4<f32>(f32(hash(0u)>>8u),f32(hash(1u)>>8u),f32(hash(2u)>>8u),f32(hash(0xffffffffu)>>8u)); }`,
      });
      const pipeline = await device.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'hashProbe' },
      });
      const output = device.createBuffer({ size: 16, usage: 128 | 4 });
      const read = device.createBuffer({ size: 16, usage: 1 | 8 });
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(
        0,
        device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [{ binding: 1, resource: { buffer: output } }],
        }),
      );
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(output, 0, read, 0, 16);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(1);
      check(
        Array.from(new Float32Array(read.getMappedRange())).join(',') ===
          '0,6850960,13701921,6776962',
        'Sampler golden vectors',
      );
      read.unmap();
      read.destroy();
      output.destroy();
      device.destroy();
      const canvas = document.createElement('canvas');
      const callbacks = new Map();
      let serial = 0;
      const scheduler = {
        now: () => 0,
        request: (f) => {
          callbacks.set(++serial, f);
          return serial;
        },
        cancel: (i) => callbacks.delete(i),
      };
      const backend = await create(canvas, {
        captureSamples: 2,
        previewSamples: 2,
        maxSurfaceInteractions: 1,
        features: ['progressive', 'shadows'],
        scheduler,
      });
      check((await backend.capturePixels(2, 2))[3] === 255, 'Empty black capture');
      backend.resize(16, 12, 1);
      const vp = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      const g = {
        positions: Float32Array.from([-2, -2, 0, 1, 2, -2, 0, 1, 0, 2, 0, 1]),
        normals: Float32Array.from([0, 0, -1, 0, 0, -1, 0, 0, -1]),
        colors: new Float32Array(12).fill(1),
        weights: new Float32Array(12),
        bones: new Uint16Array(3),
        materials: [
          {
            model: 'surface-v1',
            baseColor: [0, 0, 0],
            emission: [2, 0, 0],
            glossiness: 1,
            metallicity: 1,
            transmission: 1,
            reflectivity: 1,
            ior: 1.5,
          },
        ],
        materialIds: new Uint32Array([0]),
      };
      backend.render({ viewProjection: vp });
      backend.upload(g);
      const beforeRender = await backend.capturePixels(16, 12);
      check(beforeRender[(6 * 16 + 8) * 4] > 200, 'Frame before upload was discarded');
      backend.render({ viewProjection: vp });
      while (backend.getProgress().samples < 1 && backend.isAvailable())
        await new Promise((r) => setTimeout(r, 5));
      check(backend.getProgress().samples === 1, 'First sample');
      const cb = callbacks.values().next().value;
      callbacks.clear();
      cb(0);
      while (backend.getProgress().samples < 2 && backend.isAvailable())
        await new Promise((r) => setTimeout(r, 5));
      check(backend.getProgress().samples === 2, 'Progressive sample');
      backend.render({ viewProjection: vp.slice() });
      check(backend.getProgress().samples === 2, 'Identical frame reset');
      const old = backend.getProgress();
      const pending = backend.capturePixels(16, 12);
      backend.upload({
        ...g,
        positions: new Float32Array(),
        normals: new Float32Array(),
        colors: new Float32Array(),
        weights: new Float32Array(),
        bones: new Uint16Array(),
        materials: [],
        materialIds: new Uint32Array(),
      });
      backend.render({ viewProjection: vp });
      const a = await pending;
      const center = (6 * 16 + 8) * 4;
      check(
        a[center] > 200 && a[center + 1] === 0 && a[center + 3] === 255,
        'Emissive triangle/capture snapshot',
      );
      backend.upload(g);
      backend.render({ viewProjection: vp });
      const b = await backend.capturePixels(16, 12);
      check(
        a.every((v, i) => v === b[i]),
        'History changed capture',
      );
      while (backend.getProgress().samples < 1 && backend.isAvailable())
        await new Promise((r) => setTimeout(r, 5));
      const progress = backend.getProgress();
      await backend.capturePixels(4, 3);
      check(backend.getProgress().samples === progress.samples, 'Capture changed preview');
      const moved = vp.slice();
      moved[12] = 4;
      backend.render({ viewProjection: vp, bones: [moved] });
      const translated = await backend.capturePixels(16, 12);
      check(translated[center] === 0, 'GPU bone/refit did not move triangle');
      check(g.positions[0] === -2, 'Source geometry mutated');
      backend.render({ viewProjection: vp });
      const ball = buildGeometry({
        irVersion: 1,
        commands: [
          {
            kind: 'ball',
            frame: {
              position: [0, 0, 0],
              orientation: [0, 0, 0, 1],
              scale: 0.5,
              color: [1, 1, 1, 0],
              weight: [0, 0, 0, 0],
              material: { emission: [0, 2, 0] },
            },
          },
        ],
      });
      check(ball.ok, 'BALL build');
      backend.upload(ball.buffers);
      backend.render({ viewProjection: vp });
      const sphere = await backend.capturePixels(16, 12);
      check(sphere[center + 1] > 200 && sphere[center] === 0, 'Analytic BALL image');
      const stale = callbacks.values().next().value;
      check(typeof stale === 'function', 'Missing scheduled callback');
      backend.upload({ ...g, positions: g.positions.map((v, i) => (i % 4 < 2 ? v * 1e-5 : v)) });
      const tinyView = vp.slice();
      tinyView[0] = 1e5;
      tinyView[5] = 1e5;
      backend.render({ viewProjection: tinyView });
      const revision = backend.getProgress().revision;
      stale(0);
      const tiny = await backend.capturePixels(16, 12);
      check(tiny[center] > 200, 'Tiny nondegenerate triangle missed');
      check(
        backend.getProgress().revision === revision && backend.getProgress().samples === 1,
        'Stale callback submitted work',
      );
      for (const args of [
        [0, 1, 1],
        [Number.NaN, 1, 1],
        [0.1, 0.1, 1],
        [1, 1, 0],
      ])
        backend.resize(...args);
      check(canvas.width === 16 && canvas.height === 12, 'Invalid resize changed backing size');
      const shadowValues = [];
      for (const shadows of [false, true]) {
        const test = await create(document.createElement('canvas'), {
          captureSamples: 1,
          maxSurfaceInteractions: 1,
          features: shadows ? ['shadows'] : [],
        });
        const vertices = [
          -3, -3, 0, 1, 3, -3, 0, 1, 0, 3, 0, 1, 1, -3, -3, 1, 1, 3, -3, 1, 1, 3, 1, 1, 1, -3, -3,
          1, 1, 3, 1, 1, 1, -3, 1, 1,
        ];
        test.upload({
          positions: Float32Array.from(vertices),
          normals: Float32Array.from(Array.from({ length: 9 }, () => [0, 0, -1]).flat()),
          colors: new Float32Array(36).fill(1),
          weights: new Float32Array(36),
          bones: new Uint16Array(9),
        });
        test.render({
          viewProjection: vp,
          lights: [{ position: [2, 0, -2], color: [50, 50, 50] }],
        });
        const pixels = await test.capturePixels(16, 12);
        shadowValues.push(pixels[center]);
        check(test.isAvailable(), 'Shadow GPU failure');
        test.dispose();
      }
      check(shadowValues[0] > shadowValues[1] + 100, 'Direct shadow visibility ineffective');
      const indirect = [];
      for (const budget of [1, 2]) {
        const test = await create(document.createElement('canvas'), {
          captureSamples: 4,
          maxSurfaceInteractions: budget,
        });
        const points = [
          -3, -3, 0, 1, 3, -3, 0, 1, 0, 3, 0, 1, -1000, -1000, -2, 1, 1000, -1000, -2, 1, 1000,
          1000, -2, 1, -1000, -1000, -2, 1, 1000, 1000, -2, 1, -1000, 1000, -2, 1,
        ];
        const material = {
          model: 'surface-v1',
          baseColor: [1, 1, 1],
          emission: [0, 0, 0],
          glossiness: 1,
          metallicity: 0,
          reflectivity: 0,
          transmission: 0,
          ior: 1.5,
        };
        test.upload({
          positions: Float32Array.from(points),
          normals: Float32Array.from(Array.from({ length: 9 }, () => [0, 0, -1]).flat()),
          colors: new Float32Array(36).fill(1),
          weights: new Float32Array(36),
          bones: new Uint16Array(9),
          materials: [material, { ...material, emission: [2, 0, 0] }],
          materialIds: Uint32Array.from([0, 1, 1]),
        });
        test.render({ viewProjection: vp });
        indirect.push((await test.capturePixels(16, 12))[center]);
        test.dispose();
      }
      check(indirect[0] === 0 && indirect[1] > 200, 'Indirect diffuse transport failed');
      const cancelled = await create(document.createElement('canvas'), { captureSamples: 32 });
      cancelled.upload(g);
      cancelled.render({ viewProjection: vp });
      const pendingCancel = cancelled.capturePixels(16, 12).then(
        () => false,
        (e) => e.code === 'RND-E005',
      );
      cancelled.dispose();
      check(await pendingCancel, 'Disposed capture did not reject');
      check(!cancelled.getProgress().refining, 'Disposed progress still refining');
      let rejected = false;
      try {
        backend.resize(1e9, 1e9, 1);
      } catch {
        rejected = true;
      }
      check(rejected && canvas.width === 16, 'Atomic resize');
      check(backend.isAvailable(), 'GPU validation failure');
      backend.dispose();
      check(!backend.isAvailable() && !callbacks.size, 'Disposal');
      return {
        result: 'PASS',
        triangle: Array.from(a.slice(center, center + 4)),
        ball: Array.from(sphere.slice(center, center + 4)),
        progress: old,
      };
    }),
  );
});
