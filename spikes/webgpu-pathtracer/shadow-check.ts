import type { BvhStrategy } from './bvh-strategy.js';
// Browser-only directed checks of the actual WGSL. Instrumentation is injected
// only here; the renderer never loads this module or counts triangle tests.
import { buildBvh } from './bvh.js';
import { type LoopMode, loopSource } from './loop-source.js';
import source from './trace.wgsl?raw';

interface Segment {
  name: string;
  origin: readonly [number, number, number];
  direction: readonly [number, number, number];
  limit: number;
  blocked: boolean;
  nearest?: number;
}

const segments: readonly Segment[] = [
  {
    name: 'layered blockers',
    origin: [0, 0, 0],
    direction: [0, 0, 1],
    limit: 40,
    blocked: true,
    nearest: 1,
  },
  { name: 'endpoint excluded', origin: [0, 0, 0], direction: [0, 0, 1], limit: 1, blocked: false },
  {
    name: 'beyond light excluded',
    origin: [0, 0, 0],
    direction: [0, 0, 1],
    limit: 0.99,
    blocked: false,
  },
  {
    name: 'before light accepted',
    origin: [0, 0, 0],
    direction: [0, 0, 1],
    limit: 1.01,
    blocked: true,
    nearest: 1,
  },
  {
    name: 'behind origin excluded',
    origin: [0, 0, 0],
    direction: [0, 0, -1],
    limit: 40,
    blocked: false,
  },
  {
    name: 'opposite triangle side',
    origin: [0, 0, 33],
    direction: [0, 0, -1],
    limit: 40,
    blocked: true,
    nearest: 32,
  },
  { name: 'parallel ray', origin: [0, 0, 0], direction: [1, 0, 0], limit: 40, blocked: false },
  { name: 'miss all bounds', origin: [100, 0, 0], direction: [0, 0, 1], limit: 40, blocked: false },
  {
    name: 'self hit excluded',
    origin: [0, 0, 1],
    direction: [0, 0, 1],
    limit: 0.5,
    blocked: false,
  },
  {
    name: 'within epsilon excluded',
    origin: [0, 0, 0.99995],
    direction: [0, 0, 1],
    limit: 0.5,
    blocked: false,
  },
  {
    name: 'above epsilon accepted',
    origin: [0, 0, 0.9998],
    direction: [0, 0, 1],
    limit: 0.5,
    blocked: true,
    nearest: 1,
  },
  {
    name: 'triangle edge',
    origin: [-2, -2, 0],
    direction: [0, 0, 1],
    limit: 40,
    blocked: true,
    nearest: 1,
  },
  {
    name: 'degenerate triangle ignored',
    origin: [0, 0, 0.5],
    direction: [0, 0, 1],
    limit: 0.4,
    blocked: false,
  },
];

export async function checkShadowVisibility(
  loops: LoopMode = 'original',
  builder: BvhStrategy = 'median',
) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('Directed shadow checks need real WebGPU');
  const device = await adapter.requestDevice();
  const buffers: GPUBuffer[] = [];
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (event) => errors.push(event.error.message));
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage: GPUBufferUsageFlags,
  ) => {
    const buffer = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    buffers.push(buffer);
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  try {
    // A degenerate triangle followed by 32 front/back-facing layers. Traversal
    // sees a blocker early; nearest-hit still examines the rest of that leaf.
    const positions = new Float32Array(33 * 12);
    const packed = new Float32Array(33 * 36);
    for (let tri = 0; tri < 33; tri++) {
      const vertices = tri
        ? [-2, -2, tri, 2, -2, tri, 0, 2, tri]
        : [0, 0, 0.5, 0, 0, 0.5, 0, 0, 0.5];
      for (let vertex = 0; vertex < 3; vertex++) {
        const point = [...vertices.slice(vertex * 3, vertex * 3 + 3), 1];
        positions.set(point, tri * 12 + vertex * 4);
        packed.set(point, tri * 36 + vertex * 12);
      }
    }
    const bvh = buildBvh(positions, builder);
    const triangles = upload(packed, GPUBufferUsage.STORAGE);
    const nodes = upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE);
    const indices = upload(bvh.indices, GPUBufferUsage.STORAGE);
    const uniformData = new Uint32Array(32);
    uniformData[26] = 33;
    const uniform = upload(uniformData, GPUBufferUsage.UNIFORM);
    const rays = new Float32Array(segments.length * 8);
    for (const [i, segment] of segments.entries()) {
      rays.set([...segment.origin, segment.limit, ...segment.direction, 0], i * 8);
    }
    const input = upload(rays, GPUBufferUsage.STORAGE);
    const output = device.createBuffer({
      size: segments.length * 16,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    const readback = device.createBuffer({
      size: output.size,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    buffers.push(output, readback);
    if (!source.includes('var hit = previous;'))
      throw new Error('Triangle counter injection point missing');
    const code = `var<private> triangleTests: u32;\n${source.replace('var hit = previous;', 'triangleTests += 1u; var hit = previous;')}
struct Segment { origin: vec4<f32>, direction: vec4<f32> }
@group(1) @binding(0) var<storage, read> segments: array<Segment>;
@group(1) @binding(1) var<storage, read_write> results: array<vec4<u32>>;
@compute @workgroup_size(1)
fn check(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x >= arrayLength(&segments)) { return; }
  let ray = segments[id.x];
  triangleTests = 0u;
  let hit = closest(ray.origin.xyz, ray.direction.xyz, ray.origin.w);
  let closestTests = triangleTests;
  triangleTests = 0u;
  let blocked = occluded(ray.origin.xyz, ray.direction.xyz, ray.origin.w);
  results[id.x] = vec4<u32>(hit.triangle, u32(blocked), closestTests, triangleTests);
}`;
    const module = device.createShaderModule({ code: loopSource(code, loops) });
    const diagnostics = await module.getCompilationInfo();
    const failures = diagnostics.messages.filter((message) => message.type === 'error');
    if (failures.length) throw new Error(failures.map((message) => message.message).join('\n'));
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'check' },
    });
    const geometry = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: triangles } },
        { binding: 3, resource: { buffer: uniform } },
        { binding: 4, resource: { buffer: nodes } },
        { binding: 5, resource: { buffer: indices } },
      ],
    });
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(1),
      entries: [
        { binding: 0, resource: { buffer: input } },
        { binding: 1, resource: { buffer: output } },
      ],
    });
    const witnesses = [];
    for (const mode of ['bvh', 'brute-force'] as const) {
      uniformData[31] = (mode === 'bvh' ? 1 : 0) | 2;
      device.queue.writeBuffer(uniform, 0, uniformData);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, geometry);
      pass.setBindGroup(1, group);
      pass.dispatchWorkgroups(segments.length);
      pass.end();
      encoder.copyBufferToBuffer(output, 0, readback, 0, output.size);
      device.queue.submit([encoder.finish()]);
      await readback.mapAsync(GPUMapMode.READ);
      try {
        const data = new Uint32Array(readback.getMappedRange());
        for (const [i, segment] of segments.entries()) {
          const nearest = data[i * 4];
          const blocked = data[i * 4 + 1] === 1;
          if (blocked !== segment.blocked || (nearest !== 0xffffffff) !== blocked)
            throw new Error(`${mode}: visibility mismatch for ${segment.name}`);
          if (segment.nearest !== undefined && nearest !== segment.nearest)
            throw new Error(`${mode}: closest hit changed for ${segment.name}`);
        }
        const closestTests = data[2] as number;
        const anyTests = data[3] as number;
        if (!(anyTests > 0 && anyTests < closestTests))
          throw new Error(`${mode}: any-hit failed to exit early (${anyTests}/${closestTests})`);
        witnesses.push({ mode, closestTests, anyTests });
      } finally {
        readback.unmap();
      }
    }
    await device.queue.onSubmittedWorkDone();
    if (errors.length) throw new Error(errors.join('\n'));
    return { segments: segments.length, witnesses };
  } finally {
    for (const buffer of buffers) buffer.destroy();
    device.destroy();
  }
}
