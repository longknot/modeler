import clipDrawSource from './atlas-clip-draw.wgsl?raw';
import drawSource from './atlas-draw.wgsl?raw';
import emitSource from './atlas-emit.wgsl?raw';
import fragmentSource from './atlas-fragment.wgsl?raw';
import atlasSource from './atlas-map.wgsl?raw';
import pairsSource from './atlas-pairs.wgsl?raw';
import type { MapSize } from './occlusion-maps.js';
import { rasterGrid } from './raster-grid.js';
import { MAX_MAP_BATCH_CHUNKS, mapBatchSize } from './scheduling.js';

export type AtlasClipping = 'compute' | 'hardware';
export function validateAtlasClipping(value: unknown): asserts value is AtlasClipping {
  if (value !== 'compute' && value !== 'hardware')
    throw new Error('Atlas clipping must be compute or hardware');
}
export type AtlasCandidates = 16 | 64;
export function validateAtlasCandidates(value: unknown): asserts value is AtlasCandidates {
  if (value !== 16 && value !== 64) throw new Error('Atlas candidate window must be 16 or 64');
}
export const ATLAS_POINTS = 4096;
const HITS = ATLAS_POINTS;
const COLUMNS = Math.sqrt(HITS);
const VERTEX_BYTES = HITS * 64 * 7 * 3 * 16;
const STATUS_BYTES = MAX_MAP_BATCH_CHUNKS * 32;
const QUERY_BYTES = MAX_MAP_BATCH_CHUNKS * 64;
const FRAME_BYTES = 80; // Shared RasterFrame WGSL stride.
const FRAME_PREFIX = 32 + 64 + HITS * 2 * 4 + HITS * 32;
const PAIR_BYTES = HITS * 64 * 8;
export interface AtlasMetrics {
  windows: number;
  batches: number;
  firstBatchWindows: number;
  maxBatchWindows: number;
  maxBatchWaitMs: number;
  scheduledHits: number;
  candidates: number;
  triangles: number;
  generationMs: number | null;
  rasterMs: number | null;
  reductionMs: number | null;
  statusWaitMs: number;
  readbackMs: number;
  invalidWindows: number;
  bytes: number;
  activeBytes: number;
  outputBytes: number;
}
export function addAtlas(a: AtlasMetrics | null, b: AtlasMetrics): AtlasMetrics {
  if (!a) return { ...b };
  for (const key of [
    'windows',
    'batches',
    'scheduledHits',
    'candidates',
    'triangles',
    'statusWaitMs',
    'readbackMs',
    'invalidWindows',
  ] as const)
    a[key] += b[key];
  for (const key of ['generationMs', 'rasterMs', 'reductionMs'] as const)
    if (b[key] !== null) a[key] = (a[key] ?? 0) + (b[key] as number);
  a.firstBatchWindows ||= b.firstBatchWindows;
  a.maxBatchWindows = Math.max(a.maxBatchWindows, b.maxBatchWindows);
  a.maxBatchWaitMs = Math.max(a.maxBatchWaitMs, b.maxBatchWaitMs);
  a.bytes = Math.max(a.bytes, b.bytes);
  a.activeBytes = Math.max(a.activeBytes, b.activeBytes);
  a.outputBytes = Math.max(a.outputBytes, b.outputBytes);
  return a;
}
export async function yieldAtlas(): Promise<void> {
  await new Promise<void>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      channel.port2.close();
      resolve();
    };
    channel.port2.postMessage(0);
  });
}
interface Pipelines {
  begin: GPUComputePipeline;
  end: GPUComputePipeline;
  generate: GPUComputePipeline;
  emit: GPUComputePipeline;
  reduce: GPUComputePipeline;
}
interface Core {
  clipping: AtlasClipping;
  scratch: GPUBuffer;
  vertices: GPUBuffer;
  info: GPUBuffer;
  defaults: GPUBuffer;
  indirect: GPUBuffer;
  readback: GPUBuffer;
  queries: GPUQuerySet | null;
  resolve: GPUBuffer | null;
  texture: GPUTexture;
  size: MapSize;
  group: GPUBindGroup;
  computeLayout: GPUBindGroupLayout;
  pipelineLayout: GPUPipelineLayout;
  renderGroup: GPUBindGroup;
  render: Promise<GPURenderPipeline>;
  module: Promise<GPUShaderModule>;
}
export class RasterAtlas {
  private cores = new Map<AtlasClipping, Core>();
  private clipping: AtlasClipping = 'compute';
  private get core() {
    return this.cores.get(this.clipping);
  }
  private disposed = false;
  private compaction = true;
  private pending = new Map<string, Promise<Pipelines>>();
  private ready = new Map<string, Pipelines>();
  constructor(
    private device: GPUDevice,
    private base: GPUBindGroupLayout,
    private range: GPUBindGroupLayout,
    private source: string,
  ) {}
  get bytes(): number {
    return [...this.cores.values()].reduce((sum, c) => sum + this.workspace(c), 0);
  }
  get activeBytes(): number {
    return this.core ? this.workspace(this.core) : 0;
  }
  private workspace(c: Core): number {
    return (
      c.vertices.size +
      c.scratch.size +
      16 +
      32 +
      36 +
      STATUS_BYTES +
      QUERY_BYTES +
      (c.resolve?.size ?? 0) +
      (COLUMNS * (c.size + 2)) ** 2 * 4
    );
  }
  private make(size: MapSize, clipping: AtlasClipping): Core {
    const outputBytes = clipping === 'hardware' ? PAIR_BYTES : VERTEX_BYTES;
    if (
      outputBytes >
      Math.min(this.device.limits.maxStorageBufferBindingSize, this.device.limits.maxBufferSize)
    )
      throw new Error('Atlas scratch exceeds device limits');
    const alignment = Math.max(16, this.device.limits.minStorageBufferOffsetAlignment);
    const frameOffset = Math.ceil((FRAME_PREFIX + 4) / alignment) * alignment;
    const padding = (frameOffset - FRAME_PREFIX) / 4;
    const scratchBytes = frameOffset + HITS * FRAME_BYTES + HITS * 64 * 4;
    const buffer = (bytes: number, usage: GPUBufferUsageFlags) =>
      this.device.createBuffer({ size: bytes, usage });
    const scratch = buffer(
      scratchBytes,
      GPUBufferUsage.STORAGE |
        GPUBufferUsage.INDIRECT |
        GPUBufferUsage.COPY_DST |
        GPUBufferUsage.COPY_SRC,
    );
    const vertices = buffer(outputBytes, GPUBufferUsage.STORAGE);
    const info = buffer(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    const defaults = buffer(32, GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST);
    this.device.queue.writeBuffer(defaults, 0, new Uint32Array([0, 1, 0, 0, 0, 0, 0, 0]));
    // Indirect arguments must not alias writable storage in a compute usage scope.
    const indirect = buffer(36, GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST);
    const readback = buffer(
      STATUS_BYTES + QUERY_BYTES,
      GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    );
    const queries = this.device.features.has('timestamp-query')
      ? this.device.createQuerySet({ type: 'timestamp', count: MAX_MAP_BATCH_CHUNKS * 8 })
      : null;
    const resolve = queries
      ? buffer(QUERY_BYTES, GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC)
      : null;
    const computeLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, texture: { sampleType: 'float' } },
        {
          binding: 3,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform', minBindingSize: 16 },
        },
      ],
    });
    const pipelineLayout = this.device.createPipelineLayout({
      bindGroupLayouts: [this.base, this.range, computeLayout],
    });
    const renderLayout = this.device.createBindGroupLayout({
      entries:
        clipping === 'hardware'
          ? [
              {
                binding: 0,
                visibility: GPUShaderStage.VERTEX,
                buffer: { type: 'read-only-storage' },
              },
              {
                binding: 1,
                visibility: GPUShaderStage.VERTEX,
                buffer: { type: 'read-only-storage' },
              },
              {
                binding: 2,
                visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
                buffer: { type: 'uniform', minBindingSize: 16 },
              },
            ]
          : [
              {
                binding: 0,
                visibility: GPUShaderStage.VERTEX,
                buffer: { type: 'read-only-storage' },
              },
              {
                binding: 1,
                visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
                buffer: { type: 'uniform', minBindingSize: 16 },
              },
            ],
    });
    const renderGroup = this.device.createBindGroup({
      layout: renderLayout,
      entries:
        clipping === 'hardware'
          ? [
              { binding: 0, resource: { buffer: vertices } },
              {
                binding: 1,
                resource: { buffer: scratch, offset: frameOffset, size: HITS * FRAME_BYTES },
              },
              { binding: 2, resource: { buffer: info } },
            ]
          : [
              { binding: 0, resource: { buffer: vertices } },
              { binding: 1, resource: { buffer: info } },
            ],
    });
    const code =
      clipping === 'hardware'
        ? `enable clip_distances;\n${this.source}\n${fragmentSource}\n${clipDrawSource}`
        : `${fragmentSource}\n${drawSource}`;
    const renderModule = this.device.createShaderModule({ code });
    const render = this.device.createRenderPipelineAsync({
      layout: this.device.createPipelineLayout({
        bindGroupLayouts:
          clipping === 'hardware' ? [this.base, this.range, renderLayout] : [renderLayout],
      }),
      vertex: { module: renderModule, entryPoint: 'atlasVertex' },
      fragment: {
        module: renderModule,
        entryPoint: 'atlasFragment',
        targets: [{ format: 'rgba8unorm' }],
      },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
    });
    // Register a rejection handler immediately; initialize() awaits the same promise.
    void render.catch(() => {});
    const shader = this.device.createShaderModule({
      code: `${this.source}\nconst ATLAS_HITS: u32 = ${HITS}u;\nconst ATLAS_PADDING: u32 = ${padding}u;\n${atlasSource}\n${clipping === 'hardware' ? pairsSource : emitSource}`,
    });
    const module = (async () => {
      const result = await shader.getCompilationInfo();
      const errors = result.messages.filter((m) => m.type === 'error');
      if (errors.length) throw new Error(errors.map((m) => m.message).join('\n'));
      return shader;
    })();
    void module.catch(() => {});
    const texture = this.texture(size);
    const group = this.group(computeLayout, scratch, vertices, info, texture);
    return {
      clipping,
      scratch,
      vertices,
      info,
      defaults,
      indirect,
      readback,
      queries,
      resolve,
      texture,
      size,
      group,
      computeLayout,
      pipelineLayout,
      renderGroup,
      render,
      module,
    };
  }
  private texture(size: MapSize) {
    const edge = COLUMNS * (size + 2);
    return this.device.createTexture({
      size: [edge, edge],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
  }
  private group(
    layout: GPUBindGroupLayout,
    scratch: GPUBuffer,
    vertices: GPUBuffer,
    info: GPUBuffer,
    texture: GPUTexture,
  ) {
    return this.device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer: scratch } },
        { binding: 1, resource: { buffer: vertices } },
        { binding: 2, resource: texture.createView() },
        { binding: 3, resource: { buffer: info } },
      ],
    });
  }
  async initialize(
    size: MapSize,
    compact = true,
    clipping: AtlasClipping = 'compute',
  ): Promise<void> {
    if (this.disposed) throw new Error('Atlas unavailable');
    validateAtlasClipping(clipping);
    if (clipping === 'hardware' && !this.device.features.has('clip-distances'))
      throw new Error('Atlas hardware clipping requires clip-distances');
    this.clipping = clipping;
    let c = this.cores.get(clipping);
    if (!c) {
      c = this.make(size, clipping);
      this.cores.set(clipping, c);
    }
    if (c.size !== size) {
      c.texture.destroy();
      c.texture = this.texture(size);
      c.size = size;
      c.group = this.group(c.computeLayout, c.scratch, c.vertices, c.info, c.texture);
    }
    const key = `${clipping}/${size}/${compact}`;
    let pending = this.pending.get(key);
    if (!pending) {
      pending = (async () => {
        const module = await c.module;
        const disk = rasterGrid(size);
        const pipeline = (entryPoint: string) =>
          this.device.createComputePipelineAsync({
            layout: c.pipelineLayout,
            compute: {
              module,
              entryPoint,
              constants: {
                ATLAS_COMPACT: compact ? 1 : 0,
                RASTER_EDGE: size,
                DISK_LOW: disk.bits[0] as number,
                DISK_HIGH: disk.bits[1] as number,
                DISK_CELLS: disk.count,
              },
            },
          });
        const [generate, emit, reduce, begin, end] = await Promise.all([
          pipeline('atlasCandidates'),
          pipeline('atlasEmit'),
          pipeline('atlasReduce'),
          pipeline('atlasBegin'),
          pipeline('atlasEnd'),
        ]);
        const result = { generate, emit, reduce, begin, end };
        this.ready.set(key, result);
        return result;
      })();
      this.pending.set(key, pending);
    }
    await Promise.all([pending, c.render]);
    if (this.disposed) throw new Error('Atlas unavailable');
    this.compaction = compact;
  }
  private writes(
    stage: number,
    enabled: boolean,
    begin = true,
    end = true,
    window = 0,
  ): GPUComputePassTimestampWrites | undefined {
    const queries = this.core?.queries;
    return enabled && queries && (begin || end)
      ? {
          querySet: queries,
          ...(begin ? { beginningOfPassWriteIndex: window * 8 + stage * 2 } : {}),
          ...(end ? { endOfPassWriteIndex: window * 8 + stage * 2 + 1 } : {}),
        }
      : undefined;
  }
  captureTiming(enabled: boolean) {
    return this.writes(0, enabled);
  }
  async run(
    group: GPUBindGroup,
    range: GPUBindGroup,
    points: number,
    quota: AtlasCandidates,
    triangles: number,
    profiling: boolean,
    capture: boolean,
    current: () => boolean,
    submitted: (windows: number) => void,
    adaptive = true,
  ) {
    const c = this.core;
    const p = c && this.ready.get(`${c.clipping}/${c.size}/${this.compaction}`);
    if (!c || !p) throw new Error('Initialize atlas before encoding');
    const render = await c.render;
    this.device.queue.writeBuffer(c.info, 0, new Uint32Array([c.size, c.size + 2, COLUMNS, quota]));
    const metrics: AtlasMetrics = {
      windows: 0,
      batches: 0,
      firstBatchWindows: 0,
      maxBatchWindows: 0,
      maxBatchWaitMs: 0,
      scheduledHits: 0,
      candidates: 0,
      triangles: 0,
      generationMs: null,
      rasterMs: null,
      reductionMs: null,
      statusWaitMs: 0,
      readbackMs: 0,
      invalidWindows: 0,
      bytes: this.bytes,
      activeBytes: this.activeBytes,
      outputBytes: c.vertices.size,
    };
    let captureMs: number | null = null;
    let previous = 1;
    let windowMs = 0;
    const limit = Math.ceil(triangles / quota) + 2;
    try {
      for (let window = 0; window < limit; ) {
        if (!current()) return null;
        const encoder = this.device.createCommandEncoder();
        if (window === 0) encoder.clearBuffer(c.scratch, 32);
        const count = mapBatchSize(window, limit, previous, windowMs, adaptive);
        const compute = (
          pipeline: GPUComputePipeline,
          groups: number,
          writes: GPUComputePassTimestampWrites | undefined,
          indirect?: number,
        ) => {
          const pass = encoder.beginComputePass(writes ? { timestampWrites: writes } : {});
          pass.setPipeline(pipeline);
          pass.setBindGroup(0, group);
          pass.setBindGroup(1, range);
          pass.setBindGroup(2, c.group);
          if (indirect === undefined) pass.dispatchWorkgroups(groups);
          else pass.dispatchWorkgroupsIndirect(c.indirect, indirect * 4);
          pass.end();
        };
        for (let index = 0; index < count; index++) {
          encoder.copyBufferToBuffer(c.defaults, 0, c.scratch, 0, 32);
          if (this.compaction) {
            compute(p.begin, 1, this.writes(1, profiling, true, false, index));
            encoder.copyBufferToBuffer(c.scratch, 32, c.indirect, 0, 36);
          }
          compute(
            p.generate,
            Math.ceil(points / 64),
            this.writes(1, profiling, !this.compaction, false, index),
            this.compaction ? 0 : undefined,
          );
          compute(
            p.emit,
            Math.ceil((points * quota) / 64),
            this.writes(1, profiling, false, true, index),
            this.compaction ? 3 : undefined,
          );
          const writes = this.writes(2, profiling, true, true, index);
          const pass = encoder.beginRenderPass({
            ...(writes ? { timestampWrites: writes } : {}),
            colorAttachments: [
              {
                view: c.texture.createView(),
                loadOp: window + index === 0 ? 'clear' : 'load',
                storeOp: 'store',
                clearValue: [0, 0, 0, 0],
              },
            ],
            maxDrawCount: 1,
          });
          pass.setPipeline(render);
          pass.setViewport(0, 0, COLUMNS * (c.size + 2), COLUMNS * (c.size + 2), 0, 1);
          if (c.clipping === 'hardware') {
            pass.setBindGroup(0, group);
            pass.setBindGroup(1, range);
            pass.setBindGroup(2, c.renderGroup);
          } else pass.setBindGroup(0, c.renderGroup);
          pass.drawIndirect(c.scratch, 0);
          pass.end();
          compute(
            p.reduce,
            points,
            this.writes(3, profiling, true, !this.compaction, index),
            this.compaction ? 6 : undefined,
          );
          if (this.compaction) compute(p.end, 1, this.writes(3, profiling, false, true, index));
          encoder.copyBufferToBuffer(c.scratch, 0, c.readback, index * 32, 32);
        }
        if (profiling && c.queries && c.resolve) {
          encoder.resolveQuerySet(c.queries, 0, count * 8, c.resolve, 0);
          encoder.copyBufferToBuffer(c.resolve, 0, c.readback, STATUS_BYTES, count * 64);
        }
        const start = performance.now();
        this.device.queue.submit([encoder.finish()]);
        submitted(count);
        const bytes = STATUS_BYTES + (profiling && c.queries ? count * 64 : 0);
        await c.readback.mapAsync(GPUMapMode.READ, 0, bytes);
        const waited = performance.now() - start;
        metrics.statusWaitMs += waited;
        metrics.maxBatchWaitMs = Math.max(metrics.maxBatchWaitMs, waited);
        const readStart = performance.now();
        let data: ArrayBuffer;
        try {
          data = c.readback.getMappedRange(0, bytes).slice(0);
        } finally {
          c.readback.unmap();
        }
        metrics.readbackMs += performance.now() - readStart;
        metrics.windows += count;
        metrics.batches++;
        metrics.firstBatchWindows ||= count;
        metrics.maxBatchWindows = Math.max(metrics.maxBatchWindows, count);
        let complete = false;
        let batchGpuMs = 0;
        let batchValid = true;
        for (let index = 0; index < count; index++) {
          const header = new Uint32Array(data, index * 32, 8);
          metrics.scheduledHits += this.compaction ? (header[7] as number) : points;
          metrics.candidates += header[5] as number;
          metrics.triangles += (header[0] as number) / 3;
          if (header[6])
            throw new Error(
              `Atlas emission capacity invariant failed (batch window ${index + 1}/${count}); no complete cache published`,
            );
          complete = header[4] === 0;
          if (!complete && header[5] === 0)
            throw new Error(
              `Atlas candidate stream stopped making progress (batch window ${index + 1}/${count})`,
            );
          if (profiling && c.queries) {
            const times = new BigUint64Array(data, STATUS_BYTES + index * 64, 8);
            let valid = true;
            for (const [stage, key] of [
              [1, 'generationMs'],
              [2, 'rasterMs'],
              [3, 'reductionMs'],
            ] as const) {
              const a = times[stage * 2] as bigint;
              const b = times[stage * 2 + 1] as bigint;
              if (b < a) {
                valid = false;
                continue;
              }
              const elapsed = Number(b - a) / 1e6;
              metrics[key] = (metrics[key] ?? 0) + elapsed;
              batchGpuMs += elapsed;
            }
            if (!valid) {
              metrics.invalidWindows++;
              batchValid = false;
            }
            if (capture && window + index === 0 && (times[1] as bigint) >= (times[0] as bigint))
              captureMs = Number((times[1] as bigint) - (times[0] as bigint)) / 1e6;
          }
        }
        if (!current()) return null;
        if (complete)
          return {
            metrics,
            captureMs,
            gpuMs:
              metrics.invalidWindows || metrics.generationMs === null
                ? null
                : metrics.generationMs + (metrics.rasterMs ?? 0) + (metrics.reductionMs ?? 0),
          };
        windowMs = batchValid && batchGpuMs > 0 ? batchGpuMs / count : waited / count;
        previous = count;
        window += count;
        await yieldAtlas();
      }
      throw new Error('Atlas candidate stream exceeded the triangle bound');
    } catch (error) {
      if (this.disposed || !current()) return null;
      throw error;
    }
  }
  dispose() {
    this.disposed = true;
    for (const c of this.cores.values()) {
      for (const b of [
        c.scratch,
        c.vertices,
        c.info,
        c.defaults,
        c.indirect,
        c.readback,
        c.resolve,
      ])
        b?.destroy();
      c.texture.destroy();
      c.queries?.destroy();
    }
    this.cores.clear();
  }
}
