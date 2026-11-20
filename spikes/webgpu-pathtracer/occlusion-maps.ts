import { type TraceResources, traceGroups } from './compute-layout.js';
import mapShader from './occlusion-map.wgsl?raw';
import { type GpuTimer, summarize } from './timing.js';

const POINTS_PER_DISPATCH = 1024;
export interface MapPreparation {
  reused: boolean;
  passes: number;
  submissions: number;
  wallMs: number;
  captureMs: number | null;
  projection: ReturnType<typeof summarize>;
  invalidChunks: number;
}
export function emptyPreparation(reused = false): MapPreparation {
  return {
    reused,
    passes: 0,
    submissions: 0,
    wallMs: 0,
    captureMs: null,
    projection: null,
    invalidChunks: 0,
  };
}
type BaseResources = Omit<TraceResources, 'hits' | 'maps'>;

export class OcclusionMaps {
  groups: GPUBindGroup[] = [];
  private hitBuffer: GPUBuffer | null = null;
  private resultBuffer: GPUBuffer | null = null;
  private ranges: GPUBindGroup[] = [];
  private rangeBuffer: GPUBuffer | null = null;
  private width = 0;
  private height = 0;
  private cacheKey = '';
  private prepareGroup: GPUBindGroup | null = null;
  private readonly prepareUniform: GPUBuffer;
  builds = 0;
  dispatches = 0;
  passes = 0;
  shadowSamples = 0;

  private constructor(
    private readonly device: GPUDevice,
    private readonly layout: GPUBindGroupLayout,
    readonly trace: GPUComputePipeline,
    private readonly capture: GPUComputePipeline,
    private readonly projection: GPUComputePipeline,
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
  ) {
    const module = device.createShaderModule({ code: `${source}\n${mapShader}` });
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
    const [trace, capture, projection, combine] = await Promise.all([
      device.createComputePipelineAsync({
        layout: baseLayout,
        compute: { module: traceModule, entryPoint: 'main', constants: { DEFER_PRIMARY: 1 } },
      }),
      device.createComputePipelineAsync({
        layout: baseLayout,
        compute: { module: traceModule, entryPoint: 'capturePrimary' },
      }),
      device.createComputePipelineAsync({
        layout: mapLayout,
        compute: { module, entryPoint: 'projectMap' },
      }),
      device.createComputePipelineAsync({
        layout: baseLayout,
        compute: { module, entryPoint: 'combineMap' },
      }),
    ]);
    return new OcclusionMaps(device, layout, trace, capture, projection, combine, rangeLayout);
  }

  get hits(): GPUBuffer {
    if (!this.hitBuffer) throw new Error('Occlusion maps not allocated');
    return this.hitBuffer;
  }

  bind(base: BaseResources, stride: number, slots: number, width: number, height: number): void {
    if (width !== this.width || height !== this.height) {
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
        const chunks = Math.ceil(pixels / POINTS_PER_DISPATCH);
        const data = new Uint32Array((chunks * rangeStride) / 4);
        for (let i = 0; i < chunks; i++)
          data.set(
            [
              i * POINTS_PER_DISPATCH,
              Math.min(POINTS_PER_DISPATCH, pixels - i * POINTS_PER_DISPATCH),
              0,
              0,
            ],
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
        this.width = width;
        this.height = height;
      } catch (error) {
        for (const buffer of created) buffer.destroy();
        throw error;
      }
    }
    const resources = { ...base, hits: this.hits, maps: this.resultBuffer as GPUBuffer };
    this.groups = traceGroups(this.device, this.layout, resources, stride, slots);
    this.prepareGroup = traceGroups(
      this.device,
      this.layout,
      { ...resources, uniform: this.prepareUniform },
      128,
      1,
    )[0] as GPUBindGroup;
  }

  async prepare(
    key: string,
    source: Uint8Array,
    budget: number,
    timer: GpuTimer | null,
    current: () => boolean,
  ): Promise<MapPreparation | null> {
    if (key === this.cacheKey) return emptyPreparation(true);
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
    const pass = capture.beginComputePass(
      timer ? { timestampWrites: timer.writes(0, 'compute') } : {},
    );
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
      let nanoseconds = 0n;
      let valid = true;
      for (let chunk = 0; chunk < this.ranges.length; chunk++) {
        if (!current()) return null;
        const encoder = this.device.createCommandEncoder();
        this.projectChunk(encoder, group, chunk, timer, chunk);
        const bytes = timer?.resolveBatch(encoder, chunk, this.ranges.length) ?? 0;
        this.device.queue.submit([encoder.finish()]);
        metrics.submissions++;
        this.dispatches++;
        await this.device.queue.onSubmittedWorkDone();
        if (!current()) return null;
        if (bytes && timer) {
          const values = await timer.read(bytes);
          if (!current()) return null;
          if (shadow === 0 && chunk < 32) {
            const a = values[0] as bigint;
            const b = values[1] as bigint;
            if (b >= a) metrics.captureMs = Number(b - a) / 1e6;
          }
          for (let i = 0; i < values.length; i += 8) {
            const a = values[i + 2] as bigint;
            const b = values[i + 3] as bigint;
            if (b < a) {
              metrics.invalidChunks++;
              valid = false;
            } else nanoseconds += b - a;
          }
        }
        // Let input interrupt preparation; do not queue an entire image of maps.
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
    metrics.projection = summarize(durations);
    metrics.wallMs = performance.now() - started;
    return metrics;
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
    pass.setPipeline(this.projection);
    pass.setBindGroup(0, group);
    pass.setBindGroup(1, this.ranges[chunk] as GPUBindGroup);
    pass.dispatchWorkgroups(
      Math.min(POINTS_PER_DISPATCH, this.width * this.height - chunk * POINTS_PER_DISPATCH),
    );
    pass.end();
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
  ): void {
    const pass = encoder.beginComputePass(
      timer ? { timestampWrites: timer.writes(sample, 'combine') } : {},
    );
    pass.setPipeline(this.combine);
    pass.setBindGroup(0, this.groups[slot] as GPUBindGroup);
    pass.dispatchWorkgroups(Math.ceil(this.width / 8), Math.ceil(this.height / 8));
    pass.end();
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
        { length: 64 },
        (_, i) => (((bits[Math.floor(i / 32)] as number) >>> (i % 32)) & 1) === 1,
      );
      return {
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
