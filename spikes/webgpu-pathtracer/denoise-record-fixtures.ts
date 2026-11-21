import record from './denoise-record.wgsl?raw';
import { DENOISE_PIXEL } from './denoise-source.js';
import trace from './trace.wgsl?raw';
export async function checkDenoiseRecords() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('Missing adapter');
  const device = await adapter.requestDevice();
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const buffers: GPUBuffer[] = [];
  const create = (size: number, usage: GPUBufferUsageFlags) => {
    const buffer = device.createBuffer({ size, usage });
    buffers.push(buffer);
    return buffer;
  };
  const check = (ok: boolean, message: string) => {
    if (!ok) throw Error(message);
  };
  try {
    const module = device.createShaderModule({
      code: `${trace}\n${DENOISE_PIXEL}\n${record}
@compute @workgroup_size(1) fn testRecord() {
 let surface=Surface(state.lightPosition.xyz,state.lightColor.xyz,vec3<f32>(0,0,1),vec3<f32>(state.lightPosition.w),true,0u);
 denoiseRecord(0u,vec3<f32>(0.4,0.6,0.8),surface,state.options.y==1u,state.size.z);
}`,
    });
    const uniform = create(128, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    const data = create(64, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
    const pipelines = await Promise.all(
      [false, true].map((deferred) =>
        device.createComputePipelineAsync({
          layout: 'auto',
          compute: {
            module,
            entryPoint: 'testRecord',
            constants: { DEFER_PRIMARY: Number(deferred) },
          },
        }),
      ),
    );
    const run = async (
      sample: number,
      triangle = 7,
      valid = true,
      normal = [0, 0, 1],
      albedo = 0.5,
      camera = -1,
    ) => {
      const pipeline = pipelines[Number(camera >= 0)] as GPUComputePipeline;
      const bytes = new ArrayBuffer(128);
      new Float32Array(bytes).set([0, 0, 0, albedo, ...normal, 0], 16);
      new Uint32Array(bytes).set(
        [1, 1, triangle, sample, 3, Number(valid), 0, camera < 0 ? 0 : (2 << 8) | (camera << 12)],
        24,
      );
      device.queue.writeBuffer(uniform, 0, bytes);
      const groups = [
        device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [{ binding: 3, resource: { buffer: uniform } }],
        }),
        device.createBindGroup({
          layout: pipeline.getBindGroupLayout(1),
          entries: [{ binding: 0, resource: { buffer: data } }],
        }),
      ];
      const read = create(64, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      groups.forEach((g, i) => pass.setBindGroup(i, g));
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(data, 0, read, 0, 64);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const result = new Float32Array(read.getMappedRange().slice(0));
      read.unmap();
      return result;
    };
    let result = await run(0);
    check(result[3] === 1 && Math.abs((result[0] ?? 0) - 0.4) < 1e-6, 'First guide/sum');
    result = await run(1);
    check(result[3] === 1 && Math.abs((result[0] ?? 0) - 0.8) < 1e-6, 'Guide accumulation');
    result = await run(2, 8);
    check(result[3] === 0, 'Mixed triangle not rejected');
    result = await run(3);
    check(result[3] === 0, 'Mixed rejection not sticky');
    await run(0);
    result = await run(1, 7, false);
    check(result[3] === 0, 'Miss/mirror did not invalidate');
    await run(0);
    result = await run(1, 7, true, [1, 0, 0]);
    check(result[3] === 0, 'Normal mismatch not rejected');
    await run(0);
    result = await run(1, 7, true, [0, 0, 1], 0.75);
    check(result[3] === 0, 'Albedo mismatch not rejected');
    await run(0, 7, true, [0, 0, 1], 0.5, 0);
    result = await run(0, 7, true, [0, 0, 1], 0.5, 1);
    check(result[3] === 1 && Math.abs((result[0] ?? 0) - 0.2) < 1e-6, 'Camera strata reset/weight');
    check(!errors.length, errors.join('\n'));
    return { cases: 8 };
  } finally {
    for (const buffer of buffers) buffer.destroy();
    device.destroy();
  }
}
