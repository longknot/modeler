import { cameraFlags } from './camera-sampling.js';
import { type TraceResources, traceGroups } from './compute-layout.js';
import { type LoopMode, loopSource } from './loop-source.js';
import mapShader from './occlusion-map.wgsl?raw';
import {
  ATLAS_POINTS,
  type AtlasCandidates,
  type AtlasClipping,
  type AtlasMetrics,
  RasterAtlas,
  addAtlas,
  validateAtlasCandidates,
  validateAtlasClipping,
  yieldAtlas,
} from './raster-atlas.js';
import { rasterGrid } from './raster-grid.js';
import rasterShader from './raster-map.wgsl?raw';
import { RasterPipelines } from './raster-pipelines.js';
import { type RasterTeam, validateRasterTeam } from './raster-team.js';
import { mapBatchSize } from './scheduling.js';
import { type GpuTimer, summarize } from './timing.js';

export type MapSize = 4 | 6 | 8;
export type MapProjection =
  | 'angular'
  | 'raster-hits'
  | 'raster-triangles'
  | 'raster-packets'
  | 'raster-atlas';
export type MapTriangleBatch = 1 | 4 | 8;
export function validateMapTriangleBatch(batch: unknown): asserts batch is MapTriangleBatch {
  if (batch !== 1 && batch !== 4 && batch !== 8)
    throw new Error('Triangle batch must be 1, 4 or 8');
}
type ProjectionPipelines = Readonly<
  Record<MapSize, Readonly<Record<MapTriangleBatch, GPUComputePipeline>>>
>;
export function validateMapSize(size: unknown): asserts size is MapSize {
  if (size !== 4 && size !== 6 && size !== 8) throw new Error('Map size must be 4, 6 or 8');
}

const POINTS_PER_DISPATCH = 1024;
export interface MapPreparation {
  reused: boolean;
  passes: number;
  submissions: number;
  chunks: number;
  batches: number;
  firstBatchChunks: number;
  maxBatchChunks: number;
  wallMs: number;
  captureMs: number | null;
  projection: ReturnType<typeof summarize>;
  invalidChunks: number;
  atlas: AtlasMetrics | null;
}
export function emptyPreparation(reused = false): MapPreparation {
  return {
    reused,
    passes: 0,
    submissions: 0,
    chunks: 0,
    batches: 0,
    firstBatchChunks: 0,
    maxBatchChunks: 0,
    wallMs: 0,
    captureMs: null,
    projection: null,
    invalidChunks: 0,
    atlas: null,
  };
}
type BaseResources = Omit<TraceResources, 'hits' | 'maps'>;

class OcclusionLayer {
  groups: GPUBindGroup[] = [];
  private hitBuffer: GPUBuffer | null = null;
  private resultBuffer: GPUBuffer | null = null;
  private ranges: GPUBindGroup[] = [];
  private rangeBuffer: GPUBuffer | null = null;
  private width = 0;
  private capacity = POINTS_PER_DISPATCH;
  private units = 0;
  private height = 0;
  private cacheKey = '';
  private prepareGroup: GPUBindGroup | null = null;
  private readonly prepareUniform: GPUBuffer;
  builds = 0;
  dispatches = 0;
  passes = 0;
  shadowSamples = 0;
  private mapSize: MapSize = 8;
  private projection: MapProjection = 'angular';
  private rasterTeam: RasterTeam = 8;
  private triangleBatch: MapTriangleBatch = 1;
  private atlasCandidates: AtlasCandidates = 64;
  private atlasCompaction = true;
  private atlasClipping: AtlasClipping = 'compute';

  private constructor(
    private readonly device: GPUDevice,
    private readonly layout: GPUBindGroupLayout,
    readonly trace: GPUComputePipeline,
    private readonly capture: GPUComputePipeline,
    private readonly projections: ProjectionPipelines,
    private readonly rasters: RasterPipelines,
    readonly atlas: RasterAtlas,
    private readonly combine: GPUComputePipeline,
    private readonly rangeLayout: GPUBindGroupLayout,
  ) {
    this.prepareUniform = device.createBuffer({
      size: 128,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
  }

  static async create(
    device: GPUDevice,
    layout: GPUBindGroupLayout,
    traceModule: GPUShaderModule,
    source: string,
    loops: LoopMode = 'original',
  ) {
    const module = device.createShaderModule({
      code: loopSource(`${source}\n${mapShader}`, loops),
    });
    const info = await module.getCompilationInfo();
    const errors = info.messages.filter((message) => message.type === 'error');
    if (errors.length) throw new Error(errors.map((message) => message.message).join('\n'));
    const rangeLayout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform', minBindingSize: 16 },
        },
      ],
    });
    const baseLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
    const mapLayout = device.createPipelineLayout({ bindGroupLayouts: [layout, rangeLayout] });
    const project = async (size: MapSize) => {
      const pipeline = (batch: MapTriangleBatch) =>
        device.createComputePipelineAsync({
          layout: mapLayout,
          compute: {
            module,
            entryPoint: 'projectMap',
            constants: { MAP_EDGE: size, TRIANGLE_BATCH: batch },
          },
        });
      const [single, four, eight] = await Promise.all([pipeline(1), pipeline(4), pipeline(8)]);
      return { 1: single, 4: four, 8: eight };
    };
    const rasterCode = loopSource(`${source}\n${mapShader}\n${rasterShader}`, loops);
    const rasters = new RasterPipelines(device, mapLayout, rasterCode);
    const atlas = new RasterAtlas(device, layout, rangeLayout, rasterCode);
    const [trace, capture, projection4, projection6, projection8, combine] = await Promise.all([
      device.createComputePipelineAsync({
        layout: baseLayout,
        compute: { module: traceModule, entryPoint: 'main', constants: { DEFER_PRIMARY: 1 } },
      }),
      device.createComputePipelineAsync({
        layout: baseLayout,
        compute: { module: traceModule, entryPoint: 'capturePrimary' },
      }),
      project(4),
      project(6),
      project(8),
      device.createComputePipelineAsync({
        layout: baseLayout,
        compute: { module, entryPoint: 'combineMap' },
      }),
    ]);
    return new OcclusionLayer(
      device,
      layout,
      trace,
      capture,
      { 4: projection4, 6: projection6, 8: projection8 },
      rasters,
      atlas,
      combine,
      rangeLayout,
    );
  }

  fork(): OcclusionLayer {
    return new OcclusionLayer(
      this.device,
      this.layout,
      this.trace,
      this.capture,
      this.projections,
      this.rasters,
      this.atlas,
      this.combine,
      this.rangeLayout,
    );
  }

  get cacheBytes(): number {
    return (this.hitBuffer?.size ?? 0) + (this.resultBuffer?.size ?? 0);
  }
  get hits(): GPUBuffer {
    if (!this.hitBuffer) throw new Error('Occlusion maps not allocated');
    return this.hitBuffer;
  }

  bind(
    base: BaseResources,
    stride: number,
    slots: number,
    width: number,
    height: number,
    camera = 0,
    cameras = 1,
    size: MapSize = 8,
    triangleBatch: MapTriangleBatch = 1,
    projection: MapProjection = 'angular',
    atlasCandidates: AtlasCandidates = 64,
    atlasCompaction = true,
    atlasClipping: AtlasClipping = 'compute',
    rasterTeam: RasterTeam = 8,
  ): void {
    validateMapSize(size);
    validateMapTriangleBatch(triangleBatch);
    validateAtlasCandidates(atlasCandidates);
    validateAtlasClipping(atlasClipping);
    validateRasterTeam(rasterTeam);
    if (typeof atlasCompaction !== 'boolean') throw new Error('Atlas compaction must be boolean');
    if (
      !['angular', 'raster-hits', 'raster-triangles', 'raster-packets', 'raster-atlas'].includes(
        projection,
      )
    )
      throw new Error('Unknown map projection');
    if (
      size !== this.mapSize ||
      triangleBatch !== this.triangleBatch ||
      atlasCandidates !== this.atlasCandidates ||
      atlasCompaction !== this.atlasCompaction ||
      atlasClipping !== this.atlasClipping ||
      rasterTeam !== this.rasterTeam ||
      projection !== this.projection
    )
      this.cacheKey = '';
    this.mapSize = size;
    this.projection = projection;
    this.triangleBatch = triangleBatch;
    this.atlasCandidates = atlasCandidates;
    this.atlasCompaction = atlasCompaction;
    this.atlasClipping = atlasClipping;
    this.rasterTeam = rasterTeam;
    const packets = projection === 'raster-packets';
    const capacity =
      projection === 'raster-atlas'
        ? ATLAS_POINTS
        : packets
          ? POINTS_PER_DISPATCH / 4
          : POINTS_PER_DISPATCH;
    const units = packets ? Math.ceil(width / 2) * Math.ceil(height / 2) : width * height;
    if (width !== this.width || height !== this.height || capacity !== this.capacity) {
      this.cacheKey = '';
      const pixels = width * height;
      const limit = Math.min(
        this.device.limits.maxBufferSize,
        this.device.limits.maxStorageBufferBindingSize,
      );
      if (!Number.isSafeInteger(pixels) || pixels < 1 || pixels * 64 > limit || pixels * 32 > limit)
        throw new Error('Occlusion-map targets exceed device limits');
      const created: GPUBuffer[] = [];
      try {
        const hits = this.device.createBuffer({
          size: pixels * 64,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        created.push(hits);
        const output = this.device.createBuffer({
          size: pixels * 32,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
        });
        created.push(output);
        const alignment = this.device.limits.minUniformBufferOffsetAlignment;
        const rangeStride = Math.ceil(16 / alignment) * alignment;
        const chunks = Math.ceil(units / capacity);
        const data = new Uint32Array((chunks * rangeStride) / 4);
        for (let i = 0; i < chunks; i++)
          data.set(
            [i * capacity, Math.min(capacity, units - i * capacity), 0, 0],
            (i * rangeStride) / 4,
          );
        const ranges = this.device.createBuffer({
          size: data.byteLength,
          usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
        created.push(ranges);
        this.device.queue.writeBuffer(ranges, 0, data);
        const groups = Array.from({ length: chunks }, (_, i) =>
          this.device.createBindGroup({
            layout: this.rangeLayout,
            entries: [
              { binding: 0, resource: { buffer: ranges, offset: i * rangeStride, size: 16 } },
            ],
          }),
        );
        this.hitBuffer?.destroy();
        this.resultBuffer?.destroy();
        this.rangeBuffer?.destroy();
        this.hitBuffer = hits;
        this.resultBuffer = output;
        this.rangeBuffer = ranges;
        this.ranges = groups;
        this.capacity = capacity;
        this.units = units;
        this.width = width;
        this.height = height;
      } catch (error) {
        for (const buffer of created) buffer.destroy();
        throw error;
      }
    }
    const resources = { ...base, hits: this.hits, maps: this.resultBuffer as GPUBuffer };
    this.groups = traceGroups(this.device, this.layout, resources, stride, slots, camera, cameras);
    this.prepareGroup = traceGroups(
      this.device,
      this.layout,
      { ...resources, uniform: this.prepareUniform },
      128,
      1,
    )[0] as GPUBindGroup;
  }

  async initializeProjection(): Promise<void> {
    if (this.projection === 'raster-atlas')
      await this.atlas.initialize(this.mapSize, this.atlasCompaction, this.atlasClipping);
    else if (this.projection !== 'angular')
      await this.rasters.ensure(
        this.mapSize,
        this.projection !== 'raster-hits',
        this.projection === 'raster-packets',
        this.rasterTeam,
      );
  }

  async prepare(
    key: string,
    source: Uint8Array,
    budget: number,
    timer: GpuTimer | null,
    current: () => boolean,
    adaptive = true,
  ): Promise<(MapPreparation & { projectionMs: number[] }) | null> {
    if (key === this.cacheKey) return { ...emptyPreparation(true), projectionMs: [] };
    await this.initializeProjection();
    if (!current()) return null;
    this.cacheKey = '';
    const group = this.prepareGroup;
    if (!group) throw new Error('Occlusion-map bindings missing');
    const metrics = emptyPreparation();
    const durations: number[] = [];
    const started = performance.now();
    const data = source.slice();
    const integers = new Uint32Array(data.buffer);
    integers[27] = 0;
    this.device.queue.writeBuffer(this.prepareUniform, 0, data);
    const capture = this.device.createCommandEncoder();
    const captureWrites =
      this.projection === 'raster-atlas'
        ? this.atlas.captureTiming(timer !== null)
        : timer?.writes(0, 'compute');
    const pass = capture.beginComputePass(captureWrites ? { timestampWrites: captureWrites } : {});
    pass.setPipeline(this.capture);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(Math.ceil(this.width / 8), Math.ceil(this.height / 8));
    pass.end();
    this.device.queue.submit([capture.finish()]);
    metrics.submissions++;
    await this.device.queue.onSubmittedWorkDone();
    if (!current()) return null;
    for (let shadow = 0; shadow < budget; shadow++) {
      integers[27] = shadow;
      this.device.queue.writeBuffer(this.prepareUniform, 0, data);
      if (this.projection === 'raster-atlas') {
        let gpu = 0;
        let valid = true;
        for (let chunk = 0; chunk < this.ranges.length; chunk++) {
          const result = await this.atlas.run(
            group,
            this.ranges[chunk] as GPUBindGroup,
            Math.min(this.capacity, this.units - chunk * this.capacity),
            this.atlasCandidates,
            integers[26] as number,
            timer !== null,
            shadow === 0 && chunk === 0,
            current,
            (windows) => {
              this.dispatches += windows;
            },
            adaptive,
          );
          if (!result || !current()) return null;
          metrics.atlas = addAtlas(metrics.atlas, result.metrics);
          metrics.submissions += result.metrics.batches;
          metrics.batches += result.metrics.batches;
          metrics.chunks++;
          metrics.firstBatchChunks = 1;
          metrics.maxBatchChunks = 1;
          metrics.invalidChunks += result.metrics.invalidWindows;
          if (result.captureMs !== null) metrics.captureMs = result.captureMs;
          if (result.gpuMs === null) valid = false;
          else gpu += result.gpuMs;
          await yieldAtlas();
        }
        if (valid && timer) durations.push(gpu);
        this.passes++;
        metrics.passes++;
        continue;
      }
      let nanoseconds = 0n;
      let valid = true;
      let chunk = 0;
      let previous = 1;
      let chunkMs = 0;
      let gpuChunkMs: number | null = null;
      while (chunk < this.ranges.length) {
        if (!current()) return null;
        const count = mapBatchSize(chunk, this.ranges.length, previous, chunkMs, adaptive);
        const last = chunk + count - 1;
        const encoder = this.device.createCommandEncoder();
        for (let index = chunk; index <= last; index++)
          this.projectChunk(encoder, group, index, timer, index);
        const bytes = timer?.resolveBatch(encoder, last, this.ranges.length) ?? 0;
        this.device.queue.submit([encoder.finish()]);
        const submitted = performance.now();
        metrics.submissions++;
        metrics.batches++;
        metrics.chunks += count;
        if (!metrics.firstBatchChunks) metrics.firstBatchChunks = count;
        metrics.maxBatchChunks = Math.max(metrics.maxBatchChunks, count);
        this.dispatches += count;
        await this.device.queue.onSubmittedWorkDone();
        const completed = performance.now();
        if (!current()) return null;
        if (bytes && timer) {
          const values = await timer.read(bytes);
          if (!current()) return null;
          if (shadow === 0 && last < 32) {
            const a = values[0] as bigint;
            const b = values[1] as bigint;
            if (b >= a) metrics.captureMs = Number(b - a) / 1e6;
          }
          let windowNs = 0n;
          let windowValid = true;
          for (let i = 0; i < values.length; i += 8) {
            const a = values[i + 2] as bigint;
            const b = values[i + 3] as bigint;
            if (b < a) {
              metrics.invalidChunks++;
              valid = false;
              windowValid = false;
            } else {
              nanoseconds += b - a;
              windowNs += b - a;
            }
          }
          gpuChunkMs =
            windowValid && windowNs > 0n ? Number(windowNs) / 1e6 / (values.length / 8) : null;
        }
        chunkMs = gpuChunkMs ?? (completed - submitted) / count;
        previous = count;
        chunk += count;
        // One bounded batch stays in flight; input can replace it after completion.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
      if (!current()) return null;
      if (timer && valid) durations.push(Number(nanoseconds) / 1e6);
      this.passes++;
      metrics.passes++;
    }
    this.cacheKey = key;
    this.builds++;
    this.shadowSamples = budget;
    metrics.wallMs = performance.now() - started;
    return { ...metrics, projectionMs: durations };
  }

  private projectChunk(
    encoder: GPUCommandEncoder,
    group: GPUBindGroup,
    chunk: number,
    timer: GpuTimer | null,
    query: number,
  ): void {
    const pass = encoder.beginComputePass(
      timer ? { timestampWrites: timer.writes(query, 'map') } : {},
    );
    pass.setPipeline(
      this.projection === 'angular'
        ? this.projections[this.mapSize][this.triangleBatch]
        : this.rasters.get(
            this.mapSize,
            this.projection !== 'raster-hits',
            this.projection === 'raster-packets',
            this.rasterTeam,
          ),
    );
    pass.setBindGroup(0, group);
    pass.setBindGroup(1, this.ranges[chunk] as GPUBindGroup);
    const points = Math.min(this.capacity, this.units - chunk * this.capacity);
    pass.dispatchWorkgroups(this.projection === 'raster-hits' ? Math.ceil(points / 64) : points);
    pass.end();
  }

  async projectFixture(triangles: number, adaptive = true): Promise<AtlasMetrics | null> {
    await this.initializeProjection();
    let metrics: AtlasMetrics | null = null;
    if (this.projection === 'raster-atlas') {
      for (let chunk = 0; chunk < this.ranges.length; chunk++) {
        const result = await this.atlas.run(
          this.groups[0] as GPUBindGroup,
          this.ranges[chunk] as GPUBindGroup,
          Math.min(this.capacity, this.units - chunk * this.capacity),
          this.atlasCandidates,
          triangles,
          false,
          false,
          () => true,
          () => {},
          adaptive,
        );
        if (!result) throw new Error('Fixture atlas canceled');
        metrics = addAtlas(metrics, result.metrics);
      }
      const encoder = this.device.createCommandEncoder();
      this.encodeCombine(encoder, 0, 0, null);
      this.device.queue.submit([encoder.finish()]);
    } else {
      const encoder = this.device.createCommandEncoder();
      this.encode(encoder, 0, 0, null);
      this.device.queue.submit([encoder.finish()]);
    }
    await this.device.queue.onSubmittedWorkDone();
    return metrics;
  }

  // Directed fixtures project tiny maps without the host preparation/cache loop.
  encode(encoder: GPUCommandEncoder, sample: number, slot: number, timer: GpuTimer | null): void {
    const group = this.groups[slot];
    if (!group) throw new Error('Occlusion-map bindings missing');
    for (let chunk = 0; chunk < this.ranges.length; chunk++)
      this.projectChunk(encoder, group, chunk, timer, sample);
    this.encodeCombine(encoder, sample, slot, timer);
  }

  encodeCombine(
    encoder: GPUCommandEncoder,
    sample: number,
    slot: number,
    timer: GpuTimer | null,
    begin = true,
    end = true,
  ): void {
    const pass = encoder.beginComputePass(
      timer && (begin || end)
        ? { timestampWrites: timer.writes(sample, 'combine', begin, end) }
        : {},
    );
    pass.setPipeline(this.combine);
    pass.setBindGroup(0, this.groups[slot] as GPUBindGroup);
    pass.dispatchWorkgroups(Math.ceil(this.width / 8), Math.ceil(this.height / 8));
    pass.end();
  }

  // Completed-render diagnostic. Counts describe the last shadow pass, not a pass sum.
  async work() {
    if (!this.resultBuffer) throw new Error('Occlusion maps not allocated');
    const buffer = this.device.createBuffer({
      size: this.resultBuffer.size,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const encoder = this.device.createCommandEncoder();
      encoder.copyBufferToBuffer(this.resultBuffer, 0, buffer, 0, buffer.size);
      this.device.queue.submit([encoder.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      const data = new Uint32Array(buffer.getMappedRange());
      let candidates = 0;
      let validMaps = 0;
      for (let i = 0; i < data.length; i += 8) {
        candidates += data[i + 7] as number;
        validMaps += Number(data[i + 6] !== 0);
      }
      return { candidates, validMaps };
    } finally {
      buffer.destroy();
    }
  }

  async read(x: number, y: number) {
    if (
      !this.resultBuffer ||
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      y < 0 ||
      x >= this.width ||
      y >= this.height
    )
      throw new Error('Invalid occlusion-map pixel');
    const buffer = this.device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const encoder = this.device.createCommandEncoder();
      encoder.copyBufferToBuffer(this.resultBuffer, (y * this.width + x) * 32, buffer, 0, 32);
      this.device.queue.submit([encoder.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      const data = buffer.getMappedRange();
      const floats = new Float32Array(data);
      const ints = new Uint32Array(data);
      const bits = [ints[4] as number, ints[5] as number];
      const cells = Array.from(
        { length: this.mapSize * this.mapSize },
        (_, i) => (((bits[Math.floor(i / 32)] as number) >>> (i % 32)) & 1) === 1,
      );
      const active =
        this.projection === 'angular' ? cells.map(() => true) : rasterGrid(this.mapSize).active;
      const activeCells = active.filter(Boolean).length;
      return {
        projection: this.projection,
        active,
        activeCells,
        excludedCells: cells.length - activeCells,
        visibility: ints[6] === 1 ? 1 - cells.filter(Boolean).length / activeCells : null,
        bits,
        blockedCells: cells.filter(Boolean).length,
        cells,
        valid: ints[6] === 1,
        candidates: ints[7] as number,
        radiance: [floats[0] as number, floats[1] as number, floats[2] as number],
      };
    } finally {
      buffer.destroy();
    }
  }

  dispose(): void {
    this.hitBuffer?.destroy();
    this.resultBuffer?.destroy();
    this.rangeBuffer?.destroy();
    this.prepareUniform.destroy();
    this.prepareGroup = null;
    this.cacheKey = '';
    this.hitBuffer = null;
    this.resultBuffer = null;
    this.rangeBuffer = null;
    this.groups = [];
    this.ranges = [];
    this.width = 0;
    this.height = 0;
  }
}

// Layers share pipelines and geometry, while each camera hit owns its cache.
export class OcclusionMaps {
  private cacheKey = '';
  private mapSize: MapSize = 8;
  private projection: MapProjection = 'angular';
  private rasterTeam: RasterTeam = 8;
  private triangleBatch: MapTriangleBatch = 1;
  private atlasCandidates: AtlasCandidates = 64;
  private atlasCompaction = true;
  private atlasClipping: AtlasClipping = 'compute';
  private width = 0;
  private height = 0;
  get atlasActiveBytes(): number {
    return (this.layers[0] as OcclusionLayer).atlas.activeBytes;
  }
  get atlasBytes(): number {
    return (this.layers[0] as OcclusionLayer).atlas.bytes;
  }
  get cacheBytes(): number {
    return this.layers.reduce((sum, layer) => sum + layer.cacheBytes, 0);
  }
  private constructor(private layers: OcclusionLayer[]) {}
  builds = 0;
  shadowSamples = 0;
  static async create(
    device: GPUDevice,
    layout: GPUBindGroupLayout,
    module: GPUShaderModule,
    source: string,
    loops: LoopMode = 'original',
  ) {
    return new OcclusionMaps([await OcclusionLayer.create(device, layout, module, source, loops)]);
  }
  get trace() {
    return (this.layers[0] as OcclusionLayer).trace;
  }
  get hits() {
    return (this.layers[0] as OcclusionLayer).hits;
  }
  groups: GPUBindGroup[] = [];
  private oldPasses = 0;
  private oldDispatches = 0;
  get passes() {
    return this.oldPasses + this.layers.reduce((sum, layer) => sum + layer.passes, 0);
  }
  get dispatches() {
    return this.oldDispatches + this.layers.reduce((sum, layer) => sum + layer.dispatches, 0);
  }
  bind(
    base: BaseResources,
    stride: number,
    slots: number,
    width: number,
    height: number,
    cameras = 1,
    size: MapSize = 8,
    triangleBatch: MapTriangleBatch = 1,
    projection: MapProjection = 'angular',
    atlasCandidates: AtlasCandidates = 64,
    atlasCompaction = true,
    atlasClipping: AtlasClipping = 'compute',
    rasterTeam: RasterTeam = 8,
  ): void {
    validateMapSize(size);
    validateMapTriangleBatch(triangleBatch);
    validateAtlasCandidates(atlasCandidates);
    validateAtlasClipping(atlasClipping);
    validateRasterTeam(rasterTeam);
    if (typeof atlasCompaction !== 'boolean') throw new Error('Atlas compaction must be boolean');
    if (
      !['angular', 'raster-hits', 'raster-triangles', 'raster-packets', 'raster-atlas'].includes(
        projection,
      )
    )
      throw new Error('Unknown map projection');
    cameraFlags(0, cameras, 0);
    if (
      size !== this.mapSize ||
      atlasCandidates !== this.atlasCandidates ||
      atlasCompaction !== this.atlasCompaction ||
      atlasClipping !== this.atlasClipping ||
      rasterTeam !== this.rasterTeam ||
      projection !== this.projection ||
      triangleBatch !== this.triangleBatch ||
      this.layers.length !== cameras ||
      this.width !== width ||
      this.height !== height
    )
      this.cacheKey = '';
    this.mapSize = size;
    this.projection = projection;
    this.triangleBatch = triangleBatch;
    this.atlasCandidates = atlasCandidates;
    this.atlasCompaction = atlasCompaction;
    this.atlasClipping = atlasClipping;
    this.rasterTeam = rasterTeam;
    this.width = width;
    this.height = height;
    while (this.layers.length < cameras)
      this.layers.push((this.layers[0] as OcclusionLayer).fork());
    while (this.layers.length > cameras) {
      const layer = this.layers.pop() as OcclusionLayer;
      this.oldPasses += layer.passes;
      this.oldDispatches += layer.dispatches;
      layer.dispose();
    }
    for (let camera = 0; camera < cameras; camera++)
      (this.layers[camera] as OcclusionLayer).bind(
        base,
        stride,
        slots,
        width,
        height,
        camera,
        cameras,
        size,
        triangleBatch,
        projection,
        atlasCandidates,
        atlasCompaction,
        atlasClipping,
        rasterTeam,
      );
    this.groups = [];
    for (let camera = 0; camera < cameras; camera++) {
      const layer = this.layers[camera] as OcclusionLayer;
      for (let slot = 0; slot < slots; slot++)
        this.groups[slot * cameras + camera] = layer.groups[slot] as GPUBindGroup;
    }
  }
  async initializeProjection(): Promise<void> {
    await (this.layers[0] as OcclusionLayer).initializeProjection();
  }
  async prepare(
    key: string,
    source: Uint8Array,
    budget: number,
    timer: GpuTimer | null,
    current: () => boolean,
    adaptive = true,
  ): Promise<MapPreparation | null> {
    if (key === this.cacheKey) return emptyPreparation(true);
    this.cacheKey = '';
    const metrics = emptyPreparation();
    const durations: number[] = [];
    const started = performance.now();
    for (let camera = 0; camera < this.layers.length; camera++) {
      if (!current()) return null;
      const data = source.slice();
      const integers = new Uint32Array(data.buffer);
      integers[31] = cameraFlags(integers[31] as number, this.layers.length, camera);
      const result = await (this.layers[camera] as OcclusionLayer).prepare(
        key,
        data,
        budget,
        timer,
        current,
        adaptive,
      );
      if (!result || !current()) return null;
      metrics.passes += result.passes;
      metrics.submissions += result.submissions;
      metrics.chunks += result.chunks;
      metrics.batches += result.batches;
      if (!metrics.firstBatchChunks && result.firstBatchChunks)
        metrics.firstBatchChunks = result.firstBatchChunks;
      metrics.maxBatchChunks = Math.max(metrics.maxBatchChunks, result.maxBatchChunks);
      metrics.invalidChunks += result.invalidChunks;
      if (result.atlas) metrics.atlas = addAtlas(metrics.atlas, result.atlas);
      if (result.captureMs !== null)
        metrics.captureMs = (metrics.captureMs ?? 0) + result.captureMs;
      durations.push(...result.projectionMs);
    }
    this.cacheKey = key;
    this.builds++;
    this.shadowSamples = budget;
    metrics.projection = summarize(durations);
    metrics.wallMs = performance.now() - started;
    return metrics;
  }
  projectFixture(triangles: number, adaptive = true) {
    return (this.layers[0] as OcclusionLayer).projectFixture(triangles, adaptive);
  }
  encode(encoder: GPUCommandEncoder, sample: number, slot: number, timer: GpuTimer | null): void {
    (this.layers[0] as OcclusionLayer).encode(encoder, sample, slot, timer);
  }
  encodeCombine(
    encoder: GPUCommandEncoder,
    sample: number,
    slot: number,
    timer: GpuTimer | null,
    camera = 0,
  ): void {
    (this.layers[camera] as OcclusionLayer).encodeCombine(
      encoder,
      sample,
      slot,
      timer,
      camera === 0,
      camera === this.layers.length - 1,
    );
  }
  async work() {
    const total = { candidates: 0, validMaps: 0 };
    for (const layer of this.layers) {
      const value = await layer.work();
      total.candidates += value.candidates;
      total.validMaps += value.validMaps;
    }
    return total;
  }
  read(x: number, y: number, camera = 0) {
    if (!Number.isInteger(camera) || camera < 0 || camera >= this.layers.length)
      return Promise.reject(new Error('Invalid camera sample'));
    return (this.layers[camera] as OcclusionLayer).read(x, y);
  }
  dispose(): void {
    (this.layers[0] as OcclusionLayer).atlas.dispose();
    for (const layer of this.layers) layer.dispose();
    this.groups = [];
    this.cacheKey = '';
  }
}
