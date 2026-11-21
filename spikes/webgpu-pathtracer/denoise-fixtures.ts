import { DENOISE_PIXEL } from './denoise-source.js';
import filter from './denoise.wgsl?raw';

export async function checkDenoiseFixtures() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('Missing GPU adapter');
  const device = await adapter.requestDevice();
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const buffers: GPUBuffer[] = [];
  const check = (ok: boolean, name: string) => {
    if (!ok) throw Error(name);
  };
  const near = (a: number, b: number) => Math.abs(a - b) < 2e-6;
  try {
    const module = device.createShaderModule({ code: `${DENOISE_PIXEL}\n${filter}` });
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'filterDiffuse' },
    });
    const width = 8;
    const height = 8;
    const count = width * height;
    const samples = 8;
    const create = (size: number, usage: GPUBufferUsageFlags) => {
      const buffer = device.createBuffer({ size, usage });
      buffers.push(buffer);
      return buffer;
    };
    const rawBuffer = create(count * 16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const guideBuffer = create(count * 64, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const output = create(count * 16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
    const dimensions = create(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    device.queue.writeBuffer(dimensions, 0, new Uint32Array([width, height, 0, 0]));
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [rawBuffer, guideBuffer, output, dimensions].map((buffer, binding) => ({
        binding,
        resource: { buffer },
      })),
    });
    let raw = new Float32Array(count * 4);
    let guides = new Float32Array(count * 16);
    const fill = (noise: boolean, alternateAlbedo = false) => {
      raw = new Float32Array(count * 4);
      guides = new Float32Array(count * 16);
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const i = y * width + x;
          const g = i * 16;
          const a = alternateAlbedo && (x + y) % 2 ? 0.25 : 0.75;
          const indirect = a * (0.6 + (noise ? ((x + y) % 2 ? -0.3 : 0.3) : 0));
          guides.set(
            [
              indirect * samples,
              indirect * samples,
              indirect * samples,
              1,
              x,
              y,
              0,
              1,
              0,
              0,
              1,
              0,
              a,
              a,
              a,
              0,
            ],
            g,
          );
          raw.set(
            [
              (0.2 + indirect) * samples,
              (0.3 + indirect) * samples,
              (0.4 + indirect) * samples,
              samples,
            ],
            i * 4,
          );
        }
    };
    const run = async () => {
      device.queue.writeBuffer(rawBuffer, 0, raw);
      device.queue.writeBuffer(guideBuffer, 0, guides);
      const read = create(count * 16, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(1, 1);
      pass.end();
      encoder.copyBufferToBuffer(output, 0, read, 0, count * 16);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const result = new Float32Array(read.getMappedRange().slice(0));
      read.unmap();
      return result;
    };
    fill(false);
    let result = await run();
    check(
      result.every((v, i) => near(v, (raw[i] ?? 0) / samples)),
      'Constant/direct component changed',
    );
    fill(true);
    result = await run();
    let before = 0;
    let after = 0;
    for (let y = 2; y < 6; y++)
      for (let x = 2; x < 6; x++) {
        const i = (y * width + x) * 4;
        before += ((raw[i] ?? 0) / samples - 0.65) ** 2;
        after += ((result[i] ?? 0) - 0.65) ** 2;
        check(near((result[i + 1] ?? 0) - (result[i] ?? 0), 0.1), 'Direct lighting filtered');
      }
    check(after < before * 0.1, 'Flat patch variance not reduced');
    fill(false, true);
    result = await run();
    check(
      result.every((v, i) => near(v, (raw[i] ?? 0) / samples)),
      'Albedo demodulation changed constant irradiance',
    );
    for (const boundary of ['normal', 'plane', 'ineligible'] as const) {
      fill(false);
      for (let y = 0; y < height; y++)
        for (let x = 4; x < width; x++) {
          const i = y * width + x;
          const g = i * 16;
          guides[g] = 16;
          raw[i * 4] = 17.6;
          if (boundary === 'normal') guides.set([1, 0, 0], g + 8);
          if (boundary === 'plane') guides[g + 6] = 20;
          if (boundary === 'ineligible') guides[g + 3] = 0;
        }
      result = await run();
      check(
        result.every((v, i) => near(v, (raw[i] ?? 0) / samples)),
        `${boundary} boundary leaked`,
      );
    }
    fill(true);
    for (let i = 0; i < count; i++) guides[i * 16 + 3] = 0;
    result = await run();
    check(
      result.every((v, i) => near(v, (raw[i] ?? 0) / samples)),
      'Rejected/mirror pixels changed',
    );
    fill(false);
    for (let i = 0; i < count; i++) {
      guides[i * 16 + 12] = 0;
      guides[i * 16] = 0;
      raw[i * 4] = 1.6;
    }
    result = await run();
    check(result.every(Number.isFinite), 'Black albedo nonfinite');
    check(
      result.every((v, i) => i % 4 !== 0 || near(v, 0.2)),
      'Black albedo direct changed',
    );
    check(!errors.length, errors.join('\n'));
    return { cases: 8, varianceRatio: after / before };
  } finally {
    for (const buffer of buffers) buffer.destroy();
    device.destroy();
  }
}
