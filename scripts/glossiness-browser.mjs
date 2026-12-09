import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  await page.route('**/gloss.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  );
  await page.goto(new URL('/gloss.html', url).href);
  console.log(
    await page.evaluate(async () => {
      const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
      const { createWebGPUPathTracerBackend: create } = await import(
        '/src/render/pathtracer/backend.ts'
      );
      const check = (ok, m) => {
        if (!ok) throw Error(m);
      };
      const device = await (await navigator.gpu.requestAdapter()).requestDevice();
      const module = device.createShaderModule({
        code: `${TRACE_SHADER}\n@compute @workgroup_size(1) fn glossProbe(){for(var i=0u;i<9u;i++){let a=array<f32,3>(.01,.25,1.0)[i/3u];let c=array<f32,3>(.1,.5,1.0)[i%3u];accumulation[i]=vec4<f32>(ggxD(c,a),ggxG(c,.6,a),0,0);}let s=Surface(vec3<f32>(0),vec3<f32>(0,0,1),vec3<f32>(0,0,1),vec3<f32>(.8,.3,.1),true,0u);
let w=surfaceWeights(s,0u,vec3<f32>(0,0,-1));let r=sampleSurface(s,0u,vec3<f32>(0,0,-1),w,.25,0.0,0.0);accumulation[9]=vec4<f32>(r.direction,r.pdf);accumulation[10]=vec4<f32>(r.weight,f32(r.event));let reject=sampleSurface(s,0u,vec3<f32>(0,0,-1),w,.75,0.0,0.0);accumulation[11]=vec4<f32>(reject.weight,reject.pdf);}`,
      });
      const pipeline = await device.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'glossProbe' },
      });
      const attrib = device.createBuffer({ size: 16, usage: 128 | 8 });
      const mat = device.createBuffer({ size: 48, usage: 128 | 8 });
      device.queue.writeBuffer(attrib, 0, new Uint32Array(4));
      device.queue.writeBuffer(
        mat,
        0,
        new Float32Array([0.8, 0.3, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
      );
      const output = device.createBuffer({ size: 192, usage: 128 | 4 });
      const read = device.createBuffer({ size: 192, usage: 1 | 8 });
      const enc = device.createCommandEncoder();
      const pass = enc.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(
        0,
        device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 1, resource: { buffer: output } },
            { binding: 6, resource: { buffer: attrib } },
            { binding: 7, resource: { buffer: mat } },
          ],
        }),
      );
      pass.dispatchWorkgroups(1);
      pass.end();
      enc.copyBufferToBuffer(output, 0, read, 0, 192);
      device.queue.submit([enc.finish()]);
      await read.mapAsync(1);
      const values = new Float32Array(read.getMappedRange());
      let i = 0;
      for (const a of [0.01, 0.25, 1])
        for (const c of [0.1, 0.5, 1]) {
          const d = (a * a) / (Math.PI * (c * c * (a * a - 1) + 1) ** 2);
          const lambda = (c) => (Math.sqrt(1 + (a * a * (1 - c * c)) / (c * c)) - 1) / 2;
          const g = 1 / (1 + lambda(c) + lambda(0.6));
          check(Math.abs(values[i * 4] - d) < Math.max(0.001, d * 0.001), 'Independent GGX D');
          check(Math.abs(values[i * 4 + 1] - g) < 1e-5, 'Independent Smith G');
          i++;
        }
      check(values.every(Number.isFinite), 'Raw f32 finite samples');
      check(Math.abs(values[38] - 0.5) < 1e-5, 'NDF sampled direction');
      check(Math.abs(values[39] - (1 / (4 * Math.PI)) * 0.05) < 1e-6, 'Mixture PDF');
      const expected = ((1 - Math.sqrt(0.75)) ** 5 * (2 / 3)) / 0.05;
      check(
        expected > 0 && Math.abs(values[40] - expected) < 1e-6,
        'F0zero support and weighted throughput',
      );
      check(values[43] === 2, 'Non-delta rough event');
      check(
        [44, 45, 46, 47].every((i) => values[i] === 0),
        'Rejected lower hemisphere',
      );
      read.unmap();
      attrib.destroy();
      mat.destroy();
      read.destroy();
      output.destroy();
      device.destroy();
      const vp = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      const render = async (gloss, budget, radius = 0) => {
        const b = await create(document.createElement('canvas'), {
          captureSamples: 32,
          maxSurfaceInteractions: budget,
          features: ['shadows'],
        });
        try {
          b.upload({
            positions: Float32Array.from([-100, -100, 0, 1, 100, -100, 0, 1, 0, 100, 0, 1]),
            normals: Float32Array.from([0, 0, -1, 0, 0, -1, 0, 0, -1]),
            colors: new Float32Array(12).fill(1),
            weights: new Float32Array(12),
            bones: new Uint16Array(3),
            materials: [
              {
                model: 'surface-v1',
                baseColor: [0.9, 0.4, 0.1],
                reflectivity: 0,
                metallicity: 1,
                glossiness: gloss,
                emission: [0, 0, 0],
                transmission: 0,
                ior: 1.5,
              },
            ],
            materialIds: new Uint32Array([0]),
          });
          b.render({
            viewProjection: vp,
            lights: [{ position: [0, 0, -1], color: [2, 2, 2], radius }],
          });
          const x = await b.capturePixels(24, 24);
          check(x.every(Number.isFinite), 'Finite image');
          check(x.join() === (await b.capturePixels(24, 24)).join(), 'Repeatable');
          return x;
        } finally {
          b.dispose();
        }
      };
      const sharp = await render(1, 1);
      const rough = await render(0.5, 1);
      const matte = await render(0, 1);
      check(
        rough.some((v, i) => i % 4 !== 3 && v > 20),
        'Rough pure metal receives direct point LIGHT',
      );
      check(sharp.join() !== rough.join() && rough.join() !== matte.join(), 'Gloss changes image');
      const one = await render(0.5, 1, 0.2);
      const two = await render(0.5, 2, 0.2);
      check(one.join() === two.join(), 'Finite light NEE not counted twice');
      return 'PASS glossiness: independent GGX/Smith, finite rough metal, changed image, deterministic, emitter partition';
    }),
  );
});
