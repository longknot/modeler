// Real GPU scheduling witness: geometry beyond the camera far plane makes cheap maps.
import { buildBvh } from './bvh.js';
import { cameraFlags } from './camera-sampling.js';
import { tracingLayout } from './compute-layout.js';
import { OcclusionMaps } from './occlusion-maps.js';
import { MAP_WORK_BUDGET_MS } from './scheduling.js';
import { GpuTimer } from './timing.js';
import source from './trace.wgsl?raw';

export async function checkPreparationBatches(profiling = true, requireBatching = false) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('Preparation fixtures require WebGPU');
  const timed = profiling && adapter.features.has('timestamp-query');
  const device = await adapter.requestDevice({
    requiredFeatures: timed ? ['timestamp-query'] : [],
  });
  const owned: GPUBuffer[] = [];
  let maps: OcclusionMaps | undefined;
  let timer: GpuTimer | null = null;
  const upload = (data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number) => {
    const buffer = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    owned.push(buffer);
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  try {
    timer = timed ? new GpuTimer(device) : null;
    const layout = tracingLayout(device);
    maps = await OcclusionMaps.create(
      device,
      layout,
      device.createShaderModule({ code: source }),
      source,
    );
    const width = 256;
    const height = 192;
    const positions = new Float32Array([-1, -1, 3, 1, 1, -1, 3, 1, 0, 1, 3, 1]);
    const packed = new Float32Array(36);
    for (let i = 0; i < 3; i++) packed.set(positions.subarray(i * 4, i * 4 + 4), i * 12);
    const bvh = buildBvh(positions);
    const geometry = upload(packed, GPUBufferUsage.STORAGE);
    const nodes = upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE);
    const indices = upload(bvh.indices, GPUBufferUsage.STORAGE);
    const data = new ArrayBuffer(128);
    new Float32Array(data).set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    new Uint32Array(data).set([width, height, 1, 0, 1, 1, 17, cameraFlags(3, 1, 0)], 24);
    const uniform = upload(new Uint32Array(data), GPUBufferUsage.UNIFORM);
    const sums = upload(
      new Float32Array(width * height * 4),
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    );
    const readback = device.createBuffer({
      size: sums.size,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    owned.push(readback);
    maps.bind({ geometry, nodes, indices, uniform, sums }, 128, 1, width, height);
    const reference = await maps.prepare(
      'reference',
      new Uint8Array(data),
      2,
      timer,
      () => true,
      false,
    );
    const adaptive = await maps.prepare(
      'adaptive',
      new Uint8Array(data),
      2,
      timer,
      () => true,
      true,
    );
    if (!reference || !adaptive) throw new Error('Preparation unexpectedly cancelled');
    if (
      reference.chunks !== 96 ||
      reference.batches !== 96 ||
      reference.submissions !== 97 ||
      reference.maxBatchChunks !== 1
    )
      throw new Error('One-chunk reference changed');
    if (
      adaptive.chunks !== 96 ||
      adaptive.passes !== 2 ||
      adaptive.firstBatchChunks !== 1 ||
      adaptive.maxBatchChunks > 16
    )
      throw new Error('Adaptive preparation skipped/duplicated chunks or exceeded bounds');
    const batched = adaptive.maxBatchChunks > 1 && adaptive.submissions < reference.submissions;
    const meanChunkMs = (adaptive.projection?.totalMs ?? adaptive.wallMs) / adaptive.chunks;
    if (!batched && (requireBatching || (meanChunkMs > 0 && meanChunkMs < MAP_WORK_BUDGET_MS / 2)))
      throw new Error(
        `GPU fixture did not batch despite sufficient budget: ${JSON.stringify({ timed, reference, adaptive })}`,
      );
    if (adaptive.invalidChunks || reference.invalidChunks)
      throw new Error('Invalid chunk timestamps');
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(maps.trace);
    pass.setBindGroup(0, maps.groups[0] as GPUBindGroup);
    pass.dispatchWorkgroups(width / 8, height / 8);
    pass.end();
    maps.encodeCombine(encoder, 0, 0, null);
    encoder.copyBufferToBuffer(sums, 0, readback, 0, sums.size);
    device.queue.submit([encoder.finish()]);
    await readback.mapAsync(GPUMapMode.READ);
    try {
      const pixels = new Float32Array(readback.getMappedRange());
      const expected = [0.025, 0.03, 0.04, 1];
      if (pixels.some((value, i) => Math.abs(value - (expected[i % 4] as number)) > 1e-6))
        throw new Error('Preparation batching corrupted environment output or sample count');
    } finally {
      readback.unmap();
    }
    return { timed, batched, meanChunkMs, reference, adaptive };
  } finally {
    maps?.dispose();
    timer?.dispose();
    for (const buffer of owned) buffer.destroy();
    device.destroy();
  }
}
