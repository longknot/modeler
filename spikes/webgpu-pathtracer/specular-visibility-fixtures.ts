import { traceGroups, tracingLayout } from './compute-layout.js';
import { normalMapSource } from './normal-map-source.js';
import normal from './normal-map.wgsl?raw';
import trace from './trace.wgsl?raw';

/** Controlled exact geometry: distinguish solver failures from blocked connections. */
export async function checkSpecularVisibility() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('GPU required');
  const device = await adapter.requestDevice();
  const owned: GPUBuffer[] = [];
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage: GPUBufferUsageFlags,
  ) => {
    const b = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    device.queue.writeBuffer(b, 0, data);
    owned.push(b);
    return b;
  };
  try {
    const base = tracingLayout(device);
    const test = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
    const module = device.createShaderModule({
      code: `${normalMapSource(trace, normal)}
@group(1) @binding(0) var<storage,read_write> result:array<vec4<f32>>;
@compute @workgroup_size(1) fn visibilityProbe(){
 let receiver=Surface(vec3<f32>(0,0,3),vec3<f32>(0,0,-1),vec3<f32>(0,0,-1),vec3<f32>(1),true,0u);
 let sampled=sphereLightConnection(receiver,vec3<f32>(0),1,u32(result[0].x),vec2<f32>(result[0].y,0));
 result[0]=vec4<f32>(sampled.contribution,f32(sampled.valid));
}`,
    });
    const info = await module.getCompilationInfo();
    if (info.messages.some((m) => m.type === 'error'))
      throw Error(info.messages.map((m) => m.message).join('\n'));
    const pipeline = await device.createComputePipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [base, test] }),
      compute: { module, entryPoint: 'visibilityProbe' },
    });
    const packed = new Float32Array(72);
    packed.set([0, 0, 0, 1, 0, 0, 0, 3, 0.8, 0.8, 0.8, 1]);
    const state = new Float32Array(32);
    const ints = new Uint32Array(state.buffer);
    state.set([0, 0, 4, 0.5], 16);
    state.set([1, 1, 1, 1], 20);
    ints[26] = 1;
    const resources = {
      geometry: upload(packed, GPUBufferUsage.STORAGE),
      uniform: upload(state, GPUBufferUsage.UNIFORM),
      sums: upload(new Float32Array(4), GPUBufferUsage.STORAGE),
      nodes: upload(new Uint32Array(8), GPUBufferUsage.STORAGE),
      indices: upload(new Uint32Array(1), GPUBufferUsage.STORAGE),
      hits: upload(new Float32Array(16), GPUBufferUsage.STORAGE),
      maps: upload(new Float32Array(8), GPUBufferUsage.STORAGE),
    };
    const group = traceGroups(device, base, resources, 128, 1)[0];
    if (!group) throw Error('Missing group');
    const out = upload(new Float32Array(4), GPUBufferUsage.STORAGE);
    const results = device.createBindGroup({
      layout: test,
      entries: [{ binding: 0, resource: { buffer: out } }],
    });
    const read = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    owned.push(read);
    const values: Record<string, number[]> = {};
    for (const scenario of [
      'visible',
      'wrong-target',
      'receiver-blocker',
      'light-blocker',
      'point-light',
      'overlap',
      'backface',
    ]) {
      ints[26] = scenario.includes('blocker') ? 2 : 1;
      state.set([0, 0, 4, 0.5], 16);
      if (scenario === 'point-light') state[19] = 0;
      if (scenario === 'overlap') state[18] = 1.2;
      packed.set(
        [0, 0, scenario === 'receiver-blocker' ? 2 : 3.25, 0.1, 0, 0, 0, 2, 0.5, 0.5, 0.5, 1],
        36,
      );
      device.queue.writeBuffer(resources.geometry, 0, packed);
      device.queue.writeBuffer(resources.uniform, 0, state);
      device.queue.writeBuffer(
        out,
        0,
        new Float32Array([
          scenario === 'wrong-target' ? 1 : 0,
          scenario === 'backface' ? 0 : 1,
          0,
          0,
        ]),
      );
      const enc = device.createCommandEncoder();
      const pass = enc.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, results);
      pass.dispatchWorkgroups(1);
      pass.end();
      enc.copyBufferToBuffer(out, 0, read, 0, 16);
      device.queue.submit([enc.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const data = Array.from(new Float32Array(read.getMappedRange().slice(0)));
      read.unmap();
      values[scenario] = data;
      if (
        scenario === 'visible' &&
        Math.abs((data[0] ?? 0) - 3.2 / (1.9999 + 2.5 + 2 * 1.9999 * 2.5) ** 2) > 1e-6
      )
        throw Error('Sphere connection radiometric weight');
      if (
        scenario === 'visible' ? data[3] !== 1 || !((data[0] ?? 0) > 0) : data.some((v) => v !== 0)
      )
        throw Error(`${scenario}: ${data}`);
    }
    return values;
  } finally {
    for (const b of owned) b.destroy();
    device.destroy();
  }
}
