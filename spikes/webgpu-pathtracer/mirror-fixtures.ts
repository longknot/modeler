// Actual transport shader probes, with counters injected only into this test module.
import { buildBvh } from './bvh.js';
import { traceGroups, tracingLayout } from './compute-layout.js';
import { type LoopMode, loopSource } from './loop-source.js';
import source from './trace.wgsl?raw';

export async function checkMirrorFixtures(loops: LoopMode = 'original') {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('Mirror fixtures require WebGPU');
  const device = await adapter.requestDevice();
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const owned: GPUBuffer[] = [];
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage: GPUBufferUsageFlags,
  ) => {
    const buffer = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    owned.push(buffer);
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  try {
    const marker = 'let light=sampleLight(surface.position,';
    if (!source.includes(marker)) throw Error('Mirror probe marker missing');
    const code = `var<private> probeLights:u32; var<private> probeShadows:u32; var<private> probeClosest:u32;
${source
  .replace(marker, `probeLights++; ${marker}`)
  .replace(
    'return intersectScene(origin,direction,limit,false);',
    'probeClosest++; return intersectScene(origin,direction,limit,false);',
  )
  .replace(
    'return intersectScene(origin,direction,limit,(state.options.w & 2u)!=0u)',
    'probeShadows++; return intersectScene(origin,direction,limit,(state.options.w & 2u)!=0u)',
  )}
@group(1) @binding(0) var<storage,read_write> probe:array<vec4<f32>>;
@compute @workgroup_size(1) fn checkMirror() {
 let origin=state.inverseViewProjection[0].xyz; let direction=state.inverseViewProjection[1].xyz;
 let hit=closest(origin,direction,100000.0); let surface=surfaceAt(hit,origin,direction);
 let scatter=sampleSurface(surface,direction,0.2,0.6);
 probeLights=0u; probeShadows=0u; probeClosest=0u;
 probe[0]=vec4<f32>(trace(origin,direction,100000.0,0u),1);
 probe[1]=vec4<f32>(scatter.direction,scatter.pdf);
 probe[2]=vec4<f32>(scatter.weight,f32(scatter.event));
 probe[3]=vec4<f32>(f32(probeLights),f32(probeShadows),f32(probeClosest),0);
}`;
    const module = device.createShaderModule({ code: loopSource(code, loops) });
    const diagnostics = await module.getCompilationInfo();
    const bad = diagnostics.messages.filter((m) => m.type === 'error');
    if (bad.length) throw Error(bad.map((m) => m.message).join('\n'));
    const base = tracingLayout(device);
    const outputs = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [base, outputs] }),
      compute: { module, entryPoint: 'checkMirror' },
    });
    const expectedMirror = [0.8, 0.6, 0.4];
    const cases = [
      {
        name: 'two-mirror chain',
        budget: 3,
        target: false,
        chain: true,
        radius: 0,
        expected: [0.8 * 0.8 * 0.025, 0.6 * 0.6 * 0.03, 0.4 * 0.4 * 0.04],
        lights: 0,
        shadows: 0,
      },
      {
        name: 'tiny point-like emitter',
        budget: 2,
        target: false,
        radius: 1e-20,
        expected: [0.8 * 0.025, 0.6 * 0.03, 0.4 * 0.04],
        lights: 0,
        shadows: 0,
      },
      {
        name: 'oblique reflection',
        budget: 2,
        target: false,
        oblique: true,
        radius: 0,
        expected: [0.8 * 0.025, 0.6 * 0.03, 0.4 * 0.04],
        lights: 0,
        shadows: 0,
      },
      {
        name: 'environment',
        budget: 2,
        target: false,
        radius: 0,
        expected: [0.8 * 0.025, 0.6 * 0.03, 0.4 * 0.04],
        lights: 0,
        shadows: 0,
      },
      {
        name: 'back face',
        budget: 2,
        target: false,
        back: true,
        radius: 0,
        expected: [0.8 * 0.025, 0.6 * 0.03, 0.4 * 0.04],
        lights: 0,
        shadows: 0,
      },
      {
        name: 'interaction cutoff',
        budget: 1,
        target: false,
        radius: 0.25,
        expected: [0, 0, 0],
        lights: 0,
        shadows: 0,
      },
      {
        name: 'diffuse target',
        budget: 2,
        target: true,
        radius: 0,
        expected: [0.4, 0.15, 0.3],
        lights: 1,
        shadows: 1,
      },
      {
        name: 'sphere emitter',
        budget: 2,
        target: true,
        radius: 0.25,
        expected: expectedMirror,
        lights: 0,
        shadows: 0,
      },
      {
        name: 'nearer opaque blocker',
        budget: 2,
        target: true,
        blocker: true,
        radius: 0.25,
        expected: [0, 0, 0],
        lights: 1,
        shadows: 0,
      },
      {
        name: 'inside outward emitter',
        budget: 2,
        target: true,
        inside: true,
        radius: 2,
        expected: [0, 0, 0],
        lights: 0,
        shadows: 0,
      },
    ];
    const near = (actual: number, expected: number, what: string) => {
      if (!Number.isFinite(actual) || Math.abs(actual - expected) > 3e-5)
        throw Error(`${what}: ${actual} vs ${expected}`);
    };
    const witnesses = [];
    for (const item of cases) {
      const vertices: number[] = [];
      const packed: number[] = [];
      const quad = (z: number, color: number[], mirror: boolean, tilted = false) => {
        for (const [x, y] of [
          [-10000, -10000],
          [10000, -10000],
          [10000, 10000],
          [-10000, -10000],
          [10000, 10000],
          [-10000, 10000],
        ]) {
          const depth = tilted ? -2 - (x as number) : z;
          vertices.push(x as number, y as number, depth, 1);
          packed.push(x as number, y as number, depth, 1, 0, 0, 1, Number(mirror), ...color, 0);
        }
      };
      quad(1, expectedMirror, true);
      if (item.chain) quad(-2, expectedMirror, true, true);
      if (item.target) quad(-2, [0.5, 0.25, 0.75], false);
      if (item.blocker) quad(0, [0, 0, 0], false);
      const bvh = buildBvh(new Float32Array(vertices), 'sah');
      const uniformData = new ArrayBuffer(128);
      const floats = new Float32Array(uniformData);
      const ints = new Uint32Array(uniformData);
      floats.set(item.back ? [0, 0, 2] : [0, 0, 0.2], 0);
      floats.set(item.oblique ? [0.6, 0, 0.8] : item.back ? [0, 0, -1] : [0, 0, 1], 4);
      floats.set([0, 0, item.inside ? 1 : item.radius ? -1 : 0, item.radius], 16);
      const intensity = item.radius ? Math.PI * item.radius * item.radius : Math.PI * 4;
      floats.set([intensity, intensity, intensity], 20);
      ints.set([1, 1, vertices.length / 12, 0], 24);
      ints.set([item.budget, 1, 17, 3], 28);
      const geometry = upload(new Float32Array(packed), GPUBufferUsage.STORAGE);
      const nodes = upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE);
      const indices = upload(bvh.indices, GPUBufferUsage.STORAGE);
      const uniform = upload(new Uint32Array(uniformData), GPUBufferUsage.UNIFORM);
      const dummy = upload(new Float32Array(16), GPUBufferUsage.STORAGE);
      const result = upload(new Float32Array(16), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
      const readback = device.createBuffer({
        size: 64,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });
      owned.push(readback);
      const group = traceGroups(
        device,
        base,
        {
          geometry,
          nodes,
          indices,
          uniform,
          sums: dummy,
          hits: upload(new Float32Array(16), GPUBufferUsage.STORAGE),
          maps: upload(new Float32Array(8), GPUBufferUsage.STORAGE),
        },
        128,
        1,
      )[0] as GPUBindGroup;
      const output = device.createBindGroup({
        layout: outputs,
        entries: [{ binding: 0, resource: { buffer: result } }],
      });
      for (const traversal of [3, 2]) {
        ints[31] = traversal;
        device.queue.writeBuffer(uniform, 0, uniformData);
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.setBindGroup(1, output);
        pass.dispatchWorkgroups(1);
        pass.end();
        encoder.copyBufferToBuffer(result, 0, readback, 0, 64);
        device.queue.submit([encoder.finish()]);
        await readback.mapAsync(GPUMapMode.READ);
        const data = new Float32Array(readback.getMappedRange()).slice();
        readback.unmap();
        item.expected.forEach((v, i) => near(data[i] as number, v, `${item.name} radiance ${i}`));
        [item.oblique ? 0.6 : 0, 0, item.oblique ? -0.8 : item.back ? 1 : -1, 1].forEach((v, i) =>
          near(data[4 + i] as number, v, `${item.name} direction/pdf`),
        );
        expectedMirror.forEach((v, i) =>
          near(data[8 + i] as number, v, `${item.name} reflectance`),
        );
        near(data[11] as number, 1, `${item.name} delta event`);
        near(data[12] as number, item.lights, `${item.name} light calls`);
        near(data[13] as number, item.shadows, `${item.name} shadow calls`);
        witnesses.push({
          name: item.name,
          traversal,
          radiance: Array.from(data.slice(0, 3)),
          queries: Array.from(data.slice(12, 15)),
        });
      }
    }
    if (errors.length) throw Error(errors.join('\n'));
    return { result: 'PASS', witnesses };
  } finally {
    for (const buffer of owned) buffer.destroy();
    device.destroy();
  }
}
