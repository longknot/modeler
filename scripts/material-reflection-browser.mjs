import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  await page.goto(url);
  console.log(
    await page.evaluate(async () => {
      const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
      const { createWebGPUPathTracerBackend: create } = await import(
        '/src/render/pathtracer/backend.ts'
      );
      const { buildGeometry } = await import('/src/geometry/index.ts');
      const check = (ok, message) => {
        if (!ok) throw Error(message);
      };
      const adapter = await navigator.gpu.requestAdapter();
      const device = await adapter.requestDevice();
      const module = device.createShaderModule({
        code: `${TRACE_SHADER}
@compute @workgroup_size(1) fn materialProbe() {
 let a=vec3<f32>(0.8,0.2,0.1);
 let w=reflectionWeights(a,0.25,0.5,1.0);
 accumulation[0]=vec4<f32>(w.mirror,0); accumulation[1]=vec4<f32>(w.diffuse,0);
 let s=Surface(vec3<f32>(0),vec3<f32>(0,0,-1),vec3<f32>(0,0,-1),a,true,0u);
 let m=sampleMixture(s,vec3<f32>(0,0,1),w,0.2,0.3,0.0);
 let d=sampleMixture(s,vec3<f32>(0,0,1),w,0.2,0.3,0.99);
 accumulation[2]=vec4<f32>(m.weight,f32(m.event)); accumulation[3]=vec4<f32>(d.weight,f32(d.event));
 let z=reflectionWeights(a,0.0,0.0,1.0); let o=reflectionWeights(a,1.0,0.0,1.0);
 accumulation[4]=vec4<f32>(sampleMixture(s,vec3<f32>(0,0,1),z,0.2,0.3,0.0).weight,0);
 accumulation[5]=vec4<f32>(sampleMixture(s,vec3<f32>(0,0,1),o,0.2,0.3,0.99).weight,0);
 let saturated=reflectionWeights(vec3<f32>(1,0.2,0.1),1.0,0.5,1.0);
 accumulation[7]=vec4<f32>(sampleMixture(s,vec3<f32>(0,0,1),saturated,0.2,0.3,0.999).weight,0);
 accumulation[6]=vec4<f32>(reflectionWeights(a,0.25,0.5,0.0).mirror,0);
}`,
      });
      const pipeline = await device.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'materialProbe' },
      });
      const output = device.createBuffer({ size: 128, usage: 128 | 4 });
      const read = device.createBuffer({ size: 128, usage: 1 | 8 });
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
      encoder.copyBufferToBuffer(output, 0, read, 0, 128);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(1);
      const values = Array.from(new Float32Array(read.getMappedRange()));
      const close = (offset, expected) =>
        expected.forEach((v, i) =>
          check(
            Math.abs(values[offset + i] - v) < 1e-5,
            `GPU material vector ${offset + i}: ${values[offset + i]} != ${v}`,
          ),
        );
      close(0, [0.525, 0.225, 0.175]);
      close(4, [0.19, 0.0775, 0.04125]);
      const q = 0.525 / (0.525 + 0.19);
      close(8, [0.525 / q, 0.225 / q, 0.175 / q, 1]);
      close(12, [0.19 / (1 - q), 0.0775 / (1 - q), 0.04125 / (1 - q), 0]);
      close(28, [0, 1.04, 0.585]);
      close(16, [0.8, 0.2, 0.1]);
      close(20, [1, 1, 1]);
      close(24, [1, 1, 1]);
      check(values.every(Number.isFinite), 'Nonfinite branch weights');
      read.unmap();
      read.destroy();
      output.destroy();
      device.destroy();
      const vp = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      const base = {
        model: 'surface-v1',
        baseColor: [1, 1, 1],
        emission: [0, 0, 0],
        glossiness: 1,
        reflectivity: 1,
        metallicity: 0,
        transmission: 0,
        ior: 1.5,
      };
      const target = { ...base, baseColor: [0, 0, 0], emission: [2, 0.4, 0.1], reflectivity: 0 };
      // First mirror z=0 reflects towards emitter z=-2, behind the camera near plane.
      const points = [
        -100, -100, 0, 1, 100, -100, 0, 1, 0, 100, 0, 1, -100, -100, -2, 1, 100, -100, -2, 1, 0,
        100, -2, 1,
      ];
      const g = {
        positions: Float32Array.from(points),
        normals: Float32Array.from(Array(6).fill([0, 0, 1]).flat()),
        colors: new Float32Array(24).fill(1),
        weights: new Float32Array(24),
        bones: new Uint16Array(6),
        materials: [base, target],
        materialIds: Uint32Array.from([0, 1]),
      };
      const center = (4 * 8 + 4) * 4;
      const render = async (geometry, budget, environment = [0, 0, 0]) => {
        const b = await create(document.createElement('canvas'), {
          captureSamples: 8,
          maxSurfaceInteractions: budget,
          environment,
        });
        try {
          b.upload(geometry);
          b.render({ viewProjection: vp });
          const a = await b.capturePixels(8, 8);
          check(a.every(Number.isFinite), 'Invalid pixels');
          check(
            a.join(',') === (await b.capturePixels(8, 8)).join(','),
            'Capture is not deterministic',
          );
          return Array.from(a.slice(center, center + 4));
        } finally {
          b.dispose();
        }
      };
      check((await render(g, 1))[0] === 0, 'One-hit budget sees reflected emitter');
      const mirror = await render(g, 2);
      check(
        mirror[0] > 230 && mirror[0] > mirror[1] && mirror[1] > mirror[2],
        'Back-face triangle mirror emission',
      );
      // A tilted first mirror sends +z to +x; a second sends +x to -z.
      const chainPoints = [
        -100, -100, -100, 1, 100, -100, 100, 1, 0, 100, 0, 1, 2, -100, 99, 1, 2, 100, 99, 1, 102, 0,
        -1, 1, -100, -100, -3, 1, 100, -100, -3, 1, 0, 100, -3, 1,
      ];
      // Second plane x+z=1; at first hit near zero the reflected ray meets x=1.
      chainPoints.splice(12, 12, -99, -100, 100, 1, 101, -100, -100, 1, 1, 100, 0, 1);
      const chain = {
        ...g,
        positions: Float32Array.from(chainPoints),
        normals: Float32Array.from(Array(9).fill([0, 0, 0]).flat()),
        colors: new Float32Array(36).fill(1),
        weights: new Float32Array(36),
        bones: new Uint16Array(9),
        materialIds: Uint32Array.from([0, 0, 1]),
      };
      check((await render(chain, 2))[0] === 0, 'Two-hit budget sees chain emitter');
      check((await render(chain, 3))[0] > 230, 'Two-mirror chain missing emission');
      const ball = buildGeometry({
        irVersion: 1,
        commands: [
          {
            kind: 'ball',
            frame: {
              position: [0, 0, 1],
              orientation: [0, 0, 0, 1],
              scale: 0.9,
              color: [1, 1, 1, 0],
              weight: [0, 0, 0, 0],
              material: {
                baseColor: [0.8, 0.1, 0.02],
                metallicity: 1,
                reflectivity: 0,
                glossiness: 1,
              },
            },
          },
        ],
      });
      check(ball.ok, 'BALL fixture build');
      const metal = await render(ball.buffers, 2, [1, 1, 1]);
      check(
        metal[0] > metal[1] + 60 && metal[1] > metal[2] + 20,
        'Analytic metal reflection must be colored',
      );
      // Normal-incidence legacy diffuse and explicit r=0 have matching environment response.
      const legacy = {
        ...g,
        materials: undefined,
        materialIds: undefined,
        positions: g.positions.slice(0, 12),
        normals: g.normals.slice(0, 9),
        colors: g.colors.slice(0, 12),
        weights: g.weights.slice(0, 12),
        bones: g.bones.slice(0, 3),
      };
      const legacyImage = await render(legacy, 2, [1, 1, 1]);
      check(legacyImage[0] > 200 && legacyImage[0] === legacyImage[1], 'Legacy Lambertian changed');
      return `PASS material reflection GPU vectors, mirror=${mirror}, metal=${metal}, chain/backface/budget/determinism`;
    }),
  );
});
