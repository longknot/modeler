import { buildBvh } from './bvh.js';
import cache from './surface-probe-cache.wgsl?raw';
import { buildProbeData } from './surface-probe-data.js';
import trace from './trace.wgsl?raw';
export async function checkProbeLookup() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('No adapter');
  const device = await adapter.requestDevice();
  const buffers: GPUBuffer[] = [];
  const create = (size: number, usage: GPUBufferUsageFlags) => {
    const b = device.createBuffer({ size, usage });
    buffers.push(b);
    return b;
  };
  try {
    const positions = new Float32Array([
      -2, 0, -2, 1, 2, 0, 2, 1, 2, 0, -2, 1, -2, 0, -2, 1, -2, 0, 2, 1, 2, 0, 2, 1,
    ]);
    const packed = new Float32Array(72);
    for (let i = 0; i < 6; i++)
      packed.set([...positions.slice(i * 4, i * 4 + 4), 0, 1, 0, 0, 0.5, 0.5, 0.5, 0], i * 12);
    const data = buildProbeData(packed, buildBvh(positions), 64);
    for (let i = 0; i < 64; i++) data.cache.set([0.2, 0.3, 0.4, 1], 16 + i * 16 + 8);
    const module = device.createShaderModule({
      code: `${trace}\n${cache}
@group(1) @binding(0) var<storage,read_write> queryResult:array<vec4<f32>>;
@compute @workgroup_size(1) fn lookupProbe(){let s=Surface(state.lightPosition.xyz,state.lightColor.xyz,state.lightColor.xyz,vec3<f32>(0.5),true,0u);queryResult[0]=probeIrradiance(s);}`,
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'lookupProbe' },
    });
    const uniform = create(128, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    const probe = create(data.cache.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const output = create(16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
    const groups = [
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 3, resource: { buffer: uniform } }],
      }),
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(1),
        entries: [{ binding: 0, resource: { buffer: output } }],
      }),
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(2),
        entries: [{ binding: 0, resource: { buffer: probe } }],
      }),
    ];
    const query = async (position: readonly number[], normal: readonly number[]) => {
      const values = new Float32Array(32);
      values.set(position, 16);
      values.set(normal, 20);
      device.queue.writeBuffer(uniform, 0, values);
      device.queue.writeBuffer(probe, 0, data.cache);
      const read = create(16, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      groups.forEach((g, i) => pass.setBindGroup(i, g));
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(output, 0, read, 0, 16);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const result = Array.from(new Float32Array(read.getMappedRange()));
      read.unmap();
      return result;
    };
    const check = (ok: boolean, message: string) => {
      if (!ok) throw Error(message);
    };
    const p = Array.from(data.cache.slice(16, 19));
    const valid = await query(p, [0, 1, 0]);
    check(
      valid.slice(0, 3).every((v, i) => Math.abs(v - ([0.2, 0.3, 0.4][i] ?? 0)) < 1e-6) &&
        valid[3] === 1,
      'Constant irradiance interpolation',
    );
    check((await query(p, [0, -1, 0]))[3] === 0, 'Opposite normal leaked');
    check((await query([p[0] ?? 0, 0.2, p[2] ?? 0], [0, 1, 0]))[3] === 0, 'Plane mismatch leaked');
    check((await query([100, 0, 100], [0, 1, 0]))[3] === 0, 'Radius/grid bounds leaked');
    for (let i = 0; i < 64; i++) data.cache[16 + i * 16 + 11] = 0;
    check((await query(p, [0, 1, 0]))[3] === 0, 'Unpublished cache used');
    data.cache[3] = 0;
    check((await query(p, [0, 1, 0]))[3] === 0, 'Empty cache did not fall back');
    return { cases: 6, valid };
  } finally {
    for (const b of buffers) b.destroy();
    device.destroy();
  }
}
