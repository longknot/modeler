import { buildBvh } from './bvh.js';
import { type TraceResources, tracingLayout } from './compute-layout.js';
import { SurfaceProbes } from './surface-probes.js';
export async function checkProbeProjection() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('No GPU adapter');
  const device = await adapter.requestDevice();
  const buffers: GPUBuffer[] = [];
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const create = (size: number, usage: GPUBufferUsageFlags) => {
    const buffer = device.createBuffer({ size, usage });
    buffers.push(buffer);
    return buffer;
  };
  const base = tracingLayout(device);
  const probes = new SurfaceProbes(
    device,
    base,
    device.createBindGroupLayout({ entries: [] }),
    'original',
  );
  try {
    // Two large, oppositely oriented planes form a narrow diffuse enclosure.
    // Every center-active hemisphere cell must see the other plane in all five faces.
    const positions = new Float32Array([
      -10, 0, -10, 1, 10, 0, 10, 1, 10, 0, -10, 1, -10, 0, -10, 1, -10, 0, 10, 1, 10, 0, 10, 1, -10,
      0.002, -10, 1, 10, 0.002, -10, 1, 10, 0.002, 10, 1, -10, 0.002, -10, 1, 10, 0.002, 10, 1, -10,
      0.002, 10, 1,
    ]);
    const packed = new Float32Array(144);
    for (let i = 0; i < 12; i++)
      packed.set(
        [...positions.slice(i * 4, i * 4 + 4), 0, i < 6 ? 1 : -1, 0, 0, 0.5, 0.5, 0.5, 0],
        i * 12,
      );
    const bvh = buildBvh(positions);
    const geometry = create(packed.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const nodes = create(bvh.nodes.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const indices = create(
      bvh.indices.byteLength,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    );
    device.queue.writeBuffer(geometry, 0, packed);
    device.queue.writeBuffer(nodes, 0, bvh.nodes);
    device.queue.writeBuffer(indices, 0, bvh.indices);
    const uniform = create(128, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    const resources: TraceResources = {
      geometry,
      nodes,
      indices,
      uniform,
      sums: create(16, GPUBufferUsage.STORAGE),
      hits: create(64, GPUBufferUsage.STORAGE),
      maps: create(32, GPUBufferUsage.STORAGE),
    };
    const input = new ArrayBuffer(128);
    const floats = new Float32Array(input);
    const ints = new Uint32Array(input);
    floats.set([0, 0.001, 0, 0], 16);
    ints.set([1, 1, 4, 0, 3, 1, 0, 3], 24);
    probes.setGeometry(packed, bvh);
    await probes.prepare(
      64,
      true,
      false,
      resources,
      new Uint8Array(input),
      false,
      () => true,
      false,
    );
    const dark = await probes.read();
    for (let i = 0; i < 64; i++)
      for (let c = 0; c < 3; c++)
        if (Math.abs(dark[16 + i * 16 + 8 + c] ?? 1) > 1e-7)
          throw Error('Hardware hemisphere projection missed enclosing geometry');
    floats.set([1000, 1000, 1000, 0], 20);
    await probes.prepare(
      64,
      true,
      false,
      resources,
      new Uint8Array(input),
      false,
      () => true,
      false,
    );
    const lit = await probes.read();
    const max = Math.max(...Array.from({ length: 64 }, (_, i) => lit[16 + i * 16 + 8] ?? 0));
    if (!(max > 0.0001) || !lit.every(Number.isFinite))
      throw Error('Projected diffuse geometry was not shaded');
    if (errors.length) throw Error(errors.join('\n'));
    return { cases: 2, maxIrradiance: max, stats: probes.stats() };
  } finally {
    probes.dispose();
    for (const b of buffers) b.destroy();
    device.destroy();
  }
}
