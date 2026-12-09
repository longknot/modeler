import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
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
      const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
      const adapter = await navigator.gpu.requestAdapter();
      const device = await adapter.requestDevice();
      const module = device.createShaderModule({
        code: `${TRACE_SHADER}
@compute @workgroup_size(1) fn lightProbe(){
 let sample=sampleLight(vec3<f32>(0),vec4<f32>(0,0,-3,1),vec3<f32>(9,18,27),0.0,0.3);
 accumulation[0]=vec4<f32>(sample.direction,sample.distance);
 accumulation[1]=vec4<f32>(sample.radianceOverPdf,0);
}`,
      });
      const pipeline = await device.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'lightProbe' },
      });
      const out = device.createBuffer({ size: 32, usage: 128 | 4 });
      const read = device.createBuffer({ size: 32, usage: 1 | 8 });
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(
        0,
        device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [{ binding: 1, resource: { buffer: out } }],
        }),
      );
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(out, 0, read, 0, 32);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(1);
      const vector = Array.from(new Float32Array(read.getMappedRange()));
      const factor = 2 / (1 + Math.sqrt(8 / 9));
      const expected = [0, 0, -1, 2, factor, 2 * factor, 3 * factor, 0];
      check(
        vector.every((v, i) => Math.abs(v - expected[i]) < 1e-5),
        'GPU cone/power vector',
      );
      read.unmap();
      read.destroy();
      out.destroy();
      device.destroy();
      const backend = await create(document.createElement('canvas'), {
        captureSamples: 128,
        previewSamples: 1,
        maxSurfaceInteractions: 3,
        features: ['shadows'],
      });
      const empty = {
        positions: new Float32Array(),
        normals: new Float32Array(),
        colors: new Float32Array(),
        weights: new Float32Array(),
        bones: new Uint16Array(),
      };
      const make = (points) => ({
        ...empty,
        positions: Float32Array.from(points),
        normals: Float32Array.from(
          Array(points.length / 4)
            .fill([0, 0, -1])
            .flat(),
        ),
        colors: new Float32Array(points.length).fill(1),
        weights: new Float32Array(points.length),
        bones: new Uint16Array(points.length / 4),
      });
      const frame = (lights) => ({ viewProjection: vp, lights });
      const capture = async (g, lights, renderer = backend) => {
        renderer.upload(g);
        renderer.render(frame(lights));
        return renderer.capturePixels(32, 8);
      };
      const center = (4 * 32 + 16) * 4;
      const red = { position: [0, 0, 0], color: [1, 0, 0], radius: 0.75 };
      const green = { position: [0, 0, 0.5], color: [0, 1, 0], radius: 0.75 };
      const visible = await capture(empty, [red, green]);
      check(
        visible[center] > 100 && visible[center + 1] === 0,
        'Nearest spherical light not visible',
      );
      const tie = await capture(empty, [red, { ...red, color: [0, 1, 0] }]);
      check(tie[center] > 100 && tie[center + 1] === 0, 'Light order tie');
      const tiny = await capture(empty, [{ ...red, radius: 1e-5 }]);
      check(tiny[center] === 0, 'Tiny radius point approximation');
      const inside = await capture(empty, [{ ...red, position: [0, 0, -1], radius: 0.75 }]);
      check(inside[center] === 0, 'Outward-only interior should be black');
      const panel = make([-10, -10, -0.9, 1, 10, -10, -0.9, 1, 0, 10, -0.9, 1]);
      const hidden = await capture(panel, [red]);
      check(hidden[center] === 0, 'Geometry must occlude emitter');
      const mirror = {
        ...panel,
        materials: [
          {
            model: 'surface-v1',
            baseColor: [1, 1, 1],
            emission: [0, 0, 0],
            reflectivity: 1,
            metallicity: 0,
            glossiness: 1,
            transmission: 0,
            ior: 1.5,
          },
        ],
        materialIds: new Uint32Array([0]),
      };
      const reflected = await capture(mirror, [
        { position: [0, 0, -3], color: [2, 0, 0], radius: 0.7 },
      ]);
      check(
        reflected[center] > 150 && reflected[center + 1] === 0,
        'Mirror must show spherical light',
      );
      const shadowScene = make([
        -10, -10, 0, 1, 10, -10, 0, 1, 0, 10, 0, 1, 0.2, -10, -0.5, 1, 10, -10, -0.5, 1, 10, 10,
        -0.5, 1, 0.2, -10, -0.5, 1, 10, 10, -0.5, 1, 0.2, 10, -0.5, 1,
      ]);
      const light = { position: [0.8, 0, -2], color: [10, 10, 10], radius: 0 };
      const direct = await create(document.createElement('canvas'), {
        captureSamples: 128,
        maxSurfaceInteractions: 1,
        features: ['shadows'],
      });
      const hard = await capture(shadowScene, [light], direct);
      const soft = await capture(shadowScene, [{ ...light, radius: 0.6 }], direct);
      check(
        hard[center] === 0 && soft[center] > 20,
        `Expected a soft penumbra where point light is blocked: ${hard[center]} -> ${soft[center]}`,
      );
      // Power remains constant: central receiver sees I/(pi*d²), independent of radius.
      const receiver = make([-10, -10, 0, 1, 10, -10, 0, 1, 0, 10, 0, 1]);
      const point = await capture(
        receiver,
        [{ position: [0, 0, -3], color: [9, 9, 9], radius: 0 }],
        direct,
      );
      const area = await capture(
        receiver,
        [{ position: [0, 0, -3], color: [9, 9, 9], radius: 0.5 }],
        direct,
      );
      check(Math.abs(point[center] - area[center]) <= 3, 'Area light total power changed');
      const areaIndirect = await capture(receiver, [
        { position: [0, 0, -3], color: [9, 9, 9], radius: 0.5 },
      ]);
      check(
        areaIndirect.join(',') === area.join(','),
        'Diffuse emitter hit double-counts direct illumination',
      );
      const otherBlocker = await capture(
        receiver,
        [
          { position: [0, 0, -3], color: [9, 9, 9], radius: 0 },
          { position: [0, 0, -1.5], color: [0, 0, 0], radius: 0.3 },
        ],
        direct,
      );
      check(otherBlocker[center] === 0, 'Other spherical emitter must cast a shadow');
      direct.dispose();
      backend.render(frame([{ ...red, radius: 0.5 }]));
      const revision = backend.getProgress().revision;
      const pending = backend.capturePixels(32, 8);
      backend.render(frame([{ ...red, radius: 0 }]));
      check(backend.getProgress().revision > revision, 'Radius change must reset accumulation');
      const saved = await pending;
      check(saved[center] > 0, 'Capture lost saved radius');
      const after = await backend.capturePixels(32, 8);
      check(after[center] === 0, 'Point emitter must not be visible');
      check(
        after.join(',') === (await backend.capturePixels(32, 8)).join(','),
        'Capture is not deterministic',
      );
      for (const radius of [-1, Number.NaN, Number.POSITIVE_INFINITY, 1e7]) {
        let code;
        try {
          backend.render(frame([{ ...red, radius }]));
        } catch (e) {
          code = e.code;
        }
        check(code === 'RND-E008', 'Invalid radius admission');
      }
      backend.dispose();
      return `PASS spherical lights visibility/mirrors/shadows/power/capture; penumbra ${hard[center]} -> ${soft[center]}`;
    }),
  );
});
