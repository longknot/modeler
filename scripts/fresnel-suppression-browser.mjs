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
      const near = (a, b) => Math.abs(a - b) < 2e-5;
      const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
      const { createWebGPUPathTracerBackend: create } = await import(
        '/src/render/pathtracer/backend.ts'
      );
      const { createModeler } = await import('/src/index.ts');
      const device = await (await navigator.gpu.requestAdapter()).requestDevice();
      const owned = [];
      const buffer = (data, usage = 128) => {
        const b = device.createBuffer({ size: Math.max(16, data.byteLength), usage: usage | 8 });
        device.queue.writeBuffer(b, 0, data);
        owned.push(b);
        return b;
      };
      const out = buffer(new Float32Array(44), 128 | 4);
      const attrs = buffer(new Uint32Array([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 2]));
      const mats = buffer(
        new Float32Array([
          0.8, 0.4, 0.2, 0, 0, 0, 0, 0, 1, 0.25, 1.5, 0, 0.8, 0.4, 0.2, 0.2, 0, 0, 0, 0, 0.5, 0, 0,
          0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0,
        ]),
      );
      const module = device.createShaderModule({
        code: `${TRACE_SHADER}
@compute @workgroup_size(1) fn fresnelProbe(){
 accumulation[0]=vec4<f32>(dielectricF(1.0,1.0/1.5),dielectricF(.5,1.0/1.5),dielectricF(.6,1.5),dielectricF(0.0,1.0));
 let a=reflectionWeights(vec3<f32>(.8,.4,.2),.2,0.0,.1);accumulation[1]=vec4<f32>(a.mirror,a.diffuse.x);
 let b=reflectionWeights(vec3<f32>(.8,.4,.2),.2,1.0,.1);accumulation[2]=vec4<f32>(b.mirror,b.diffuse.x);
 let s=Surface(vec3<f32>(0),vec3<f32>(0,0,1),vec3<f32>(0,0,1),vec3<f32>(.8,.4,.2),true,0u);
 let g=sampleGlass(s,vec3<f32>(0,0,-1),1.5,1.0,.2,.3,.01);accumulation[3]=vec4<f32>(f32(g.event),g.pdf,g.weight.x,g.direction.z);
 let p=sampleGlass(s,vec3<f32>(0,0,-1),1.5,.25,.2,.3,.75);accumulation[4]=vec4<f32>(f32(p.event),p.pdf,p.weight.x,glassF(s,vec3<f32>(0,0,-1),1.5));
 let inside=Surface(vec3<f32>(0),vec3<f32>(0,0,-1),vec3<f32>(0,0,1),s.albedo,false,0u);
 let t=sampleGlass(inside,vec3<f32>(.8,0,.6),1.5,1.0,.2,.3,.99);accumulation[5]=vec4<f32>(f32(t.event),t.pdf,t.weight.x,t.direction.z);
 let unit=sampleGlass(s,normalize(vec3<f32>(1,0,-.01)),1.0,1.0,.2,.3,0.0);accumulation[6]=vec4<f32>(f32(unit.event),unit.pdf,unit.weight.x,unit.direction.z);
 let incoming=vec3<f32>(sqrt(.99),0,-.1);accumulation[7]=vec4<f32>(glossyBrdf(s,1u,incoming,vec3<f32>(0,0,1)),0);
 let weights=surfaceWeights(s,0u,vec3<f32>(0,0,-1));accumulation[8]=vec4<f32>(weights.diffuse,weights.mirror.x);
 let mirror=sampleSurface(s,2u,vec3<f32>(0,0,-1),surfaceWeights(s,2u,vec3<f32>(0,0,-1)),.2,.3,.5);accumulation[9]=vec4<f32>(f32(mirror.event),mirror.pdf,mirror.weight.x,mirror.direction.z);
 let zero=reflectionWeights(s.albedo,0.0,0.0,.1);accumulation[10]=vec4<f32>(zero.mirror,zero.diffuse.x);
}`,
      });
      const probes = [];
      try {
        for (const suppress of [false, true]) {
          const pipeline = await device.createComputePipelineAsync({
            layout: 'auto',
            compute: {
              module,
              entryPoint: 'fresnelProbe',
              constants: { SUPPRESS_FRESNEL: +suppress },
            },
          });
          const group = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
              [1, out],
              [6, attrs],
              [7, mats],
            ].map(([binding, buffer]) => ({ binding, resource: { buffer } })),
          });
          const read = device.createBuffer({ size: 176, usage: 1 | 8 });
          try {
            const enc = device.createCommandEncoder();
            const pass = enc.beginComputePass();
            pass.setPipeline(pipeline);
            pass.setBindGroup(0, group);
            pass.dispatchWorkgroups(1);
            pass.end();
            enc.copyBufferToBuffer(out, 0, read, 0, 176);
            device.queue.submit([enc.finish()]);
            await read.mapAsync(1);
            probes.push(Array.from(new Float32Array(read.getMappedRange())));
            read.unmap();
          } finally {
            read.destroy();
          }
        }
      } finally {
        for (const b of owned) b.destroy();
        device.destroy();
      }
      const [normal, suppressed] = probes;
      check(
        probes.every((v) => v.every(Number.isFinite)),
        'Nonfinite GPU Fresnel outputs',
      );
      check(
        near(normal[0], 0.04) && normal[1] > 0.08 && suppressed[0] === 0 && suppressed[1] === 0,
        'Glass non-TIR suppression',
      );
      check(normal[2] === 1 && suppressed[2] === 1 && suppressed[3] === 0, 'TIR/IOR1 response');
      check(
        near(normal[4], 0.2 + 0.8 * 0.9 ** 5) &&
          [4, 5, 6].every((i) => near(suppressed[i], 0.2)) &&
          near(suppressed[7], 0.64),
        'Opaque F0/diffuse',
      );
      check(
        [0.8, 0.4, 0.2, 0].every((v, i) => near(suppressed[8 + i], v)),
        'Metal F0 color',
      );
      check(
        normal[12] === 1 &&
          suppressed[12] === 3 &&
          suppressed[13] === 1 &&
          near(suppressed[14], 4 / 9) &&
          suppressed[15] === -1,
        'Glass branch/PDF/eta',
      );
      check(
        suppressed[16] === 0 &&
          near(suppressed[17], (Math.sqrt(0.8) / Math.PI) * 0.75) &&
          near(normal[17], (Math.sqrt(0.8) / Math.PI) * 0.72) &&
          near(suppressed[18], 0.8),
        'Partial glass diffuse PDF',
      );
      check(
        suppressed[20] === 1 && suppressed[21] === 1 && suppressed[22] === 1 && suppressed[23] < 0,
        'TIR scatter',
      );
      check(
        suppressed[24] === 3 && suppressed[25] === 1 && suppressed[26] === 1,
        'IOR1 grazing scatter',
      );
      const vh = Math.sqrt(0.55);
      const a = 0.25;
      const nh = vh;
      const nv = 0.1;
      const nl = 1;
      const D = (a * a) / (Math.PI * (1 - nh * nh + a * a * nh * nh) ** 2);
      const lambda = (c) => 0.5 * (Math.sqrt(1 + (a * a * (1 - c * c)) / (c * c)) - 1);
      const rough = (0.2 * D) / (4 * nv * nl * (1 + lambda(nv) + lambda(nl)));
      check(
        [28, 29, 30].every((i) => near(suppressed[i], rough)) && normal[28] > suppressed[28],
        'Rough direct uses same suppressed F0',
      );
      check(
        [0.6, 0.3, 0.15, 0].every((v, i) => near(suppressed[32 + i], v)),
        'Glass direct diffuse weights',
      );
      check(
        [1, 1, 1, 1].every((v, i) => near(suppressed[36 + i], v)),
        'Authored perfect mirror changed',
      );
      check(
        suppressed[40] === 0 && near(suppressed[43], 0.8) && normal[40] > 0.5,
        'Zero reflectivity grazing',
      );
      // Real camera captures use a white environment reflected by black glass.
      const source =
        'startshape MAIN\ncamerarule C\ncameratarget T\nrule C {FRAME {z 6}}\nrule T {FRAME {}}\nrule MAIN {MATERIAL {basecolor 0 0 0 transmission 1 ior 1.5 glossiness 1} BALL MATERIAL {basecolor 0 0 0 transmission 0 reflectivity 0 glossiness 1} BALL {z -4 s 3}}';
      const images = [];
      for (const override of [{}, { suppressFresnel: false }, { suppressFresnel: true }]) {
        const backend = await create(document.createElement('canvas'), {
          ...override,
          captureSamples: 128,
          previewSamples: 1,
          maxSurfaceInteractions: 8,
          environment: [1, 1, 1],
          seed: 123,
        });
        const view = createModeler({ backend });
        try {
          check(view.compile(source).ok, 'Glass capture compile');
          const image = await backend.capturePixels(24, 24);
          images.push(image);
          const again = await backend.capturePixels(24, 24);
          check(
            image.every((v, i) => v === again[i]),
            'Seeded repeat changed',
          );
        } finally {
          view.dispose();
        }
      }
      check(
        images[0].every((v, i) => v === images[1][i]),
        'False/default changed image',
      );
      check(
        images[0].some((v, i) => i % 4 !== 3 && v > images[2][i] + 5),
        'Suppression did not remove glass environment reflection',
      );
      // Verify the independent photon pipeline specializes the same immutable option.
      const descriptors = [];
      const original = GPUDevice.prototype.createComputePipelineAsync;
      GPUDevice.prototype.createComputePipelineAsync = function (d) {
        descriptors.push({ entryPoint: d.compute.entryPoint, constants: d.compute.constants });
        return original.call(this, d);
      };
      try {
        const backend = await create(document.createElement('canvas'), {
          suppressFresnel: true,
          photonMapping: { mode: 'caustics', photons: 64, maxReflections: 1 },
          captureSamples: 1,
        });
        const view = createModeler({ backend });
        try {
          check(
            view.compile(
              'startshape M\nlightrule L\nrule L {LIGHT {x 3 y 4 z 3 s .5 R 10 G 10 B 10}}\nrule M {MATERIAL {reflectivity 1 glossiness 1} BALL MATERIAL {reflectivity 0 glossiness 1} BALL {y -3 s 2}}',
            ).ok,
            'Photon option fixture compile',
          );
          await backend.capturePixels(4, 4);
          check(
            descriptors.some((d) => d.entryPoint === 'main' && d.constants.SUPPRESS_FRESNEL === 1),
            'Camera option not specialized',
          );
          check(
            descriptors.some(
              (d) => d.entryPoint === 'bakePhotons' && d.constants.SUPPRESS_FRESNEL === 1,
            ),
            'Photon option not specialized',
          );
        } finally {
          view.dispose();
        }
      } finally {
        GPUDevice.prototype.createComputePipelineAsync = original;
      }
      return 'PASS [RND-R104] GPU glass/opaque/rough/partial/TIR/IOR1 probes, default/false/true deterministic captures and photon pipeline forwarding';
    }),
  );
  if (errors.length) throw Error(errors.join('\n'));
  await page.close();
});
