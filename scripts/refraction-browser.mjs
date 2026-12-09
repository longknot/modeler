import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  console.log(
    await page.evaluate(async () => {
      const check = (v, m) => {
        if (!v) throw Error(m);
      };
      const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
      const adapter = await navigator.gpu.requestAdapter();
      const device = await adapter.requestDevice();
      const module = device.createShaderModule({
        code: `${TRACE_SHADER}
  @compute @workgroup_size(1) fn glassProbe(){
   accumulation[0]=vec4<f32>(dielectricF(1.0,1.0/1.5),dielectricF(.5,1.0/1.5),dielectricF(.75,1.5),dielectricF(.74,1.5));
   accumulation[1]=vec4<f32>(dielectricF(0.0,1.0),0,0,0);
   let s=Surface(vec3<f32>(0),vec3<f32>(0,0,1),vec3<f32>(0,0,1),vec3<f32>(.3),true,0u);
   let a=sampleGlass(s,vec3<f32>(0,0,-1),1.5,1.0,.2,.3,.5);
   accumulation[2]=vec4<f32>(a.direction,a.weight.x);accumulation[3]=vec4<f32>(f32(a.event),a.pdf,0,0);
   let inside=Surface(vec3<f32>(0),vec3<f32>(0,0,-1),vec3<f32>(0,0,1),vec3<f32>(.3),false,0u);
   let b=sampleGlass(inside,vec3<f32>(0,0,1),1.5,1.0,.2,.3,.5);
   accumulation[4]=vec4<f32>(b.direction,b.weight.x);
   let c=sampleGlass(s,vec3<f32>(.8660254,0,-.5),1.5,1.0,.2,.3,.5);
   accumulation[5]=vec4<f32>(c.direction,f32(c.event));
   let d=sampleGlass(inside,normalize(vec3<f32>(.8,0,.6)),1.5,1.0,.2,.3,.999);
   accumulation[6]=vec4<f32>(d.direction,f32(d.event));
  }`,
      });
      const info = await module.getCompilationInfo();
      check(!info.messages.some((m) => m.type === 'error'), JSON.stringify(info.messages));
      const pipeline = await device.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'glassProbe' },
      });
      const out = device.createBuffer({ size: 112, usage: 128 | 4 });
      const read = device.createBuffer({ size: 112, usage: 1 | 8 });
      const enc = device.createCommandEncoder();
      const pass = enc.beginComputePass();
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
      enc.copyBufferToBuffer(out, 0, read, 0, 112);
      device.queue.submit([enc.finish()]);
      await read.mapAsync(1);
      const values = Array.from(new Float32Array(read.getMappedRange()));
      read.unmap();
      read.destroy();
      out.destroy();
      device.destroy();
      const near = (a, b) => Math.abs(a - b) < 2e-5;
      const fresnel = (c, e) => {
        const st = e * e * (1 - c * c);
        if (st >= 1) return 1;
        const t = Math.sqrt(1 - st);
        return 0.5 * (((e * c - t) / (e * c + t)) ** 2 + ((c - e * t) / (c + e * t)) ** 2);
      };
      check(
        [fresnel(1, 1 / 1.5), fresnel(0.5, 1 / 1.5), fresnel(0.75, 1.5), 1].every((v, i) =>
          near(v, values[i]),
        ),
        'GPU Fresnel/critical',
      );
      check(
        values[4] === 0 &&
          values[8] === 0 &&
          near(values[10], -1) &&
          near(values[11], 4 / 9) &&
          values[12] === 3,
        'entry/IOR1',
      );
      check(
        near(values[18], 1) && near(values[19], 2.25) && near(values[11] * values[19], 1),
        'exit/eta cancellation',
      );
      check(
        near(values[20], Math.sqrt(3) / 3) &&
          near(values[22], -Math.sqrt(2 / 3)) &&
          values[23] === 3,
        'oblique Snell',
      );
      check(values[27] === 1 && values[26] < 0 && values.every(Number.isFinite), 'TIR scatter');
      const { createWebGPUPathTracerBackend: create } = await import(
        '/src/render/pathtracer/backend.ts'
      );
      const { createModeler } = await import('/src/index.ts');
      const face =
        'rule FACE { VERTEX {x -1 y -1} VERTEX {x 1 y -1} VERTEX {x 1 y 1} VERTEX {x -1 y -1} VERTEX {x 1 y 1} VERTEX {x -1 y 1} }';
      const box =
        'rule BOX { FACE {z 1} FACE {z -1 ry 180} FACE {y 1 rx -90} FACE {y -1 rx 90} FACE {x 1 ry 90} FACE {x -1 ry -90} }';
      const source = (shape, t) =>
        `startshape MAIN\ncamerarule C\ncameratarget T\nrule C {FRAME {z 6}}\nrule T {FRAME {}}\nrule MAIN { MATERIAL {basecolor 0 0 0 glossiness 1 reflectivity 0 transmission ${t} ior 1.5} ${shape} MATERIAL {basecolor 0 0 0 glossiness 1 reflectivity 0 transmission 0 emission 4 0 0} FACE {z -3 s 3} }\n${face}\n${box}`;
      const backend = await create(document.createElement('canvas'), {
        captureSamples: 32,
        previewSamples: 1,
        maxSurfaceInteractions: 8,
        environment: [0, 0, 0],
        seed: 123,
      });
      let geometry;
      let lastFrame;
      const proxy = new Proxy(backend, {
        get(target, key) {
          if (key === 'upload')
            return (g) => {
              geometry = g;
              target.upload(g);
            };
          if (key === 'render')
            return (frame) => {
              lastFrame = frame;
              target.render(frame);
            };
          const v = Reflect.get(target, key);
          return typeof v === 'function' ? v.bind(target) : v;
        },
      });
      const view = createModeler({ backend: proxy });
      const captures = [];
      try {
        for (const shape of ['BALL', 'BOX']) {
          const intensities = [];
          for (const t of [0, 1]) {
            const r = view.compile(source(shape, t));
            check(r.ok, JSON.stringify(r));
            const pixels = await backend.capturePixels(24, 24);
            const again = await backend.capturePixels(24, 24);
            check(
              pixels.every((v, i) => v === again[i]),
              'capture determinism',
            );
            const targeted = await create(document.createElement('canvas'), {
              captureSamples: 32,
              previewSamples: 1,
              maxSurfaceInteractions: 8,
              environment: [0, 0, 0],
              seed: 123,
              reflectionSampling: { mode: 'targeted-replacement' },
            });
            try {
              targeted.upload(geometry);
              targeted.render(lastFrame);
              const mixed = await targeted.capturePixels(24, 24);
              check(
                pixels.every((v, i) => v === mixed[i]),
                `${shape}/${t} glass camera prefix/material emission changed`,
              );
              // Remove mesh emission to isolate environment transport through glass.
              // Remove the final two backdrop triangles so the center ray can
              // reach the environment only by crossing the glass object.
              const dark = {
                ...geometry,
                positions: geometry.positions.slice(0, -24),
                normals: geometry.normals.slice(0, -18),
                colors: geometry.colors.slice(0, -24),
                weights: geometry.weights.slice(0, -24),
                bones: geometry.bones.slice(0, -6),
                materialIds: geometry.materialIds.slice(0, -2),
                materials: geometry.materials.map((m) => ({ ...m, emission: [0, 0, 0] })),
              };
              const skyImages = [];
              for (const reflectionSampling of [
                { mode: 'ordinary' },
                { mode: 'targeted-replacement' },
              ]) {
                const sky = await create(document.createElement('canvas'), {
                  reflectionSampling,
                  captureSamples: 8,
                  maxSurfaceInteractions: 8,
                  environment: [0.2, 0.3, 0.4],
                  seed: 123,
                });
                try {
                  sky.upload(dark);
                  sky.render(lastFrame);
                  skyImages.push(await sky.capturePixels(24, 24));
                } finally {
                  sky.dispose();
                }
              }
              if (t === 1)
                check(
                  skyImages[0][(12 * 24 + 12) * 4] > 50,
                  `${shape} environment through glass is black`,
                );
              check(
                skyImages[0].every((v, i) => v === skyImages[1][i]),
                `${shape}/${t} environment transport changed`,
              );
            } finally {
              targeted.dispose();
            }
            const at = (12 * 24 + 12) * 4;
            intensities.push(pixels[at]);
          }
          check(
            intensities[0] < 10 && intensities[1] > 100,
            `${shape} opaque/glass ${intensities}`,
          );
          captures.push([shape, ...intensities]);
        }
        for (const options of [
          { photonMapping: { mode: 'caustics' } },
          {
            reflectionSampling: { mode: 'targeted-replacement' },
            indirectLighting: { mode: 'bvh-normal-maps' },
          },
          { indirectLighting: { mode: 'bvh-normal-maps' } },
        ]) {
          const other = await create(document.createElement('canvas'), {
            ...options,
            captureSamples: 1,
          });
          try {
            let rejected = false;
            try {
              other.upload(geometry);
            } catch (e) {
              rejected = e.code === 'RND-E006';
            }
            check(rejected, 'glass cache must reject');
          } finally {
            other.dispose();
          }
        }
        const before = await backend.capturePixels(24, 24);
        let rejected = false;
        try {
          backend.upload({
            ...geometry,
            materials: geometry.materials.map((m) => ({ ...m, transmission: 1, glossiness: 0.5 })),
          });
        } catch (e) {
          rejected = e.code === 'RND-E006';
        }
        check(rejected, 'rough admission');
        const after = await backend.capturePixels(24, 24);
        check(
          before.every((v, i) => v === after[i]),
          'atomic rejected upload',
        );
      } finally {
        view.dispose();
      }
      return `PASS [RND-R100] [RND-R101] [RND-R102] [RND-R103] GPU glass probes/captures ${JSON.stringify(captures)}`;
    }),
  );
  if (errors.length) throw Error(errors.join('\n'));
  await page.close();
});
