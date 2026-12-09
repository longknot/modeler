import { buildBvh } from './bvh.js';
import planarSample from './planar-sample.wgsl?raw';
import bake from './surface-probe-bake.wgsl?raw';
import cache from './surface-probe-cache.wgsl?raw';
import trace from './trace.wgsl?raw';
export async function checkSurfaceProbeFixtures() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('No GPU adapter');
  const device = await adapter.requestDevice();
  const buffers: GPUBuffer[] = [];
  const textures: GPUTexture[] = [];
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const create = (size: number, usage: GPUBufferUsageFlags) => {
    const b = device.createBuffer({ size, usage });
    buffers.push(b);
    return b;
  };
  const check = (ok: boolean, message: string) => {
    if (!ok) throw Error(message);
  };
  try {
    const module = device.createShaderModule({
      code: `${trace}\n${cache}\n${planarSample}\n${bake}`,
    });
    const info = await module.getCompilationInfo();
    if (info.messages.some((m) => m.type === 'error'))
      throw Error(info.messages.map((m) => m.message).join('\n'));
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'bakeProbe' },
    });
    const texture = device.createTexture({
      size: [16, 16, 5],
      format: 'rgba32float',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    textures.push(texture);
    const disk = create(4096, GPUBufferUsage.STORAGE);
    const probe = create(
      44 * 4,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    );
    const uniform = create(128, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    const values = new Float32Array(44);
    values.set([
      0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 8, 1, 1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0,
      0, 0, 0, -1, 0, 0, 0, 1, 1, 0.95, 0.95, 0.95, 0,
    ]);
    const input = new ArrayBuffer(128);
    const floats = new Float32Array(input);
    const ints = new Uint32Array(input);
    const run = async (
      rgb: readonly number[],
      light: readonly number[],
      shadows = true,
      occluder: 'none' | 'before' | 'after' = 'none',
    ) => {
      const positions: number[] = [];
      const quad = (z: number, y0: number, y1: number) =>
        positions.push(
          -10,
          y0,
          z,
          1,
          10,
          y1,
          z,
          1,
          10,
          y0,
          z,
          1,
          -10,
          y0,
          z,
          1,
          -10,
          y1,
          z,
          1,
          10,
          y1,
          z,
          1,
        );
      quad(-1, -10, 10);
      if (occluder !== 'none')
        quad(-0.5, occluder === 'before' ? -10 : 0.6, occluder === 'before' ? 0.4 : 10);
      const bvh = buildBvh(new Float32Array(positions));
      const packed = new Float32Array((positions.length / 4) * 12);
      for (let i = 0; i < positions.length / 4; i++)
        packed.set(
          [
            positions[i * 4] ?? 0,
            positions[i * 4 + 1] ?? 0,
            positions[i * 4 + 2] ?? 0,
            1,
            0,
            0,
            1,
            i < 6 ? 1 : 0,
            0.95,
            0.95,
            0.95,
            0,
          ],
          i * 12,
        );
      const geometry = create(packed.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
      const nodes = create(bvh.nodes.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
      const indices = create(
        bvh.indices.byteLength,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      );
      device.queue.writeBuffer(geometry, 0, packed);
      device.queue.writeBuffer(nodes, 0, bvh.nodes);
      device.queue.writeBuffer(indices, 0, bvh.indices);
      floats.set(light, 16);
      floats.set([1, 1, 1, 0], 20);
      ints.set([16, 16, positions.length / 12, 0, 3, Number(shadows), 0, 3], 24);
      device.queue.writeBuffer(uniform, 0, input);
      device.queue.writeBuffer(probe, 0, values);
      const color = new Float32Array(16 * 16 * 5 * 4);
      for (let i = 0; i < color.length; i += 4)
        color.set([rgb[0] ?? 0, rgb[1] ?? 0, rgb[2] ?? 0, 1], i);
      device.queue.writeTexture(
        { texture },
        color,
        { bytesPerRow: 256, rowsPerImage: 16 },
        [16, 16, 5],
      );
      const g0 = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: geometry } },
          { binding: 3, resource: { buffer: uniform } },
          { binding: 4, resource: { buffer: nodes } },
          { binding: 5, resource: { buffer: indices } },
        ],
      });
      const g1 = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(1),
        entries: [
          { binding: 0, resource: texture.createView({ dimension: '2d-array' }) },
          { binding: 1, resource: { buffer: disk } },
        ],
      });
      const g2 = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(2),
        entries: [{ binding: 0, resource: { buffer: probe } }],
      });
      const read = create(176, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, g0);
      pass.setBindGroup(1, g1);
      pass.setBindGroup(2, g2);
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(probe, 0, read, 0, 176);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const result = Array.from(new Float32Array(read.getMappedRange()).slice(24, 28));
      read.unmap();
      return result;
    };
    const constant = await run([0.2, 0.3, 0.4], [0, 1, 0, 0]);
    check(
      constant
        .slice(0, 3)
        .every((v, i) => Math.abs(v - Math.PI * ([0.2, 0.3, 0.4][i] ?? 0)) < 2e-6),
      'Constant environment normalization',
    );
    const lit = await run([0, 0, 0], [0, 1, 0, 0.001]);
    const expected = (0.95 * 0.9996) / (4 + 0.9996 ** 2) ** 1.5;
    check(Math.abs((lit[0] ?? 0) - expected) < expected * 0.002, 'Finite mirror sphere energy');
    const grazing = await run(
      [0, 0, 0],
      [-2 * Math.sin(Math.PI / 8), 0.01, 2 * Math.cos(Math.PI / 8) - 2, 0.001],
    );
    const grazingExpected = (0.95 * 0.0096) / (4 + 0.0096 ** 2) ** 1.5;
    check(
      Math.abs((grazing[0] ?? 0) - grazingExpected) < grazingExpected * 0.01,
      'Grazing sub-cell energy lost',
    );
    for (const blocker of ['before', 'after'] as const) {
      const blocked = await run([0, 0, 0], [0, 1, 0, 0.001], true, blocker);
      check((blocked[0] ?? 1) === 0, `${blocker} mirror segment leaked`);
      const unshadowed = await run([0, 0, 0], [0, 1, 0, 0.001], false, blocker);
      check(
        Math.abs((unshadowed[0] ?? 0) - expected) < expected * 0.002,
        'Shadows toggle changed finite footprint',
      );
    }
    const outside = await run([0, 0, 0], [100, 1, 0, 0.001]);
    check((outside[0] ?? 1) === 0, 'Finite mirror footprint ignored');
    const point = await run([0, 0, 0], [0, 1, 0, 0]);
    check((point[0] ?? 1) === 0, 'Point emitter parity changed');
    check(!errors.length, errors.join('\n'));
    return { cases: 9, constant, lit, expected, grazing, grazingExpected };
  } finally {
    for (const b of buffers) b.destroy();
    for (const t of textures) t.destroy();
    device.destroy();
  }
}
