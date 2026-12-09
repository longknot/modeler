import { type TraceResources, traceGroups } from './compute-layout.js';
import { type LoopMode, loopSource } from './loop-source.js';
import { GpuTimer, summarize } from './timing.js';

/** Camera-dependent irradiance only; all paths still trace their actual fixed camera ray. */
export interface ViewTransport {
  source: () => string;
  constants: (indexed: boolean, cached: boolean) => Record<string, number>;
  captureEntry: string;
  profileEntry?: string;
  viewKey?: (data: Uint8Array) => unknown;
  tile?: { width: number; height: number };
}
export class ViewIrradianceCache {
  private key = '';
  private buffer: GPUBuffer | null = null;
  private pipelines = new Map<string, Promise<GPUComputePipeline>>();
  private disposed = false;
  private scratch = new Set<GPUBuffer>();
  private timer: GpuTimer | null = null;
  private bound: TraceResources | null = null;
  private boundBuffer: GPUBuffer | null = null;
  private groups: GPUBindGroup[] = [];
  private measurement = {
    builds: 0,
    bytes: 0,
    gpuMs: null as number | null,
    wallMs: 0,
    reused: false,
    submissions: 0,
  };
  constructor(
    private device: GPUDevice,
    private base: GPUBindGroupLayout,
    private empty: GPUBindGroupLayout,
    private emptyGroup: GPUBindGroup,
    private lighting: GPUBindGroupLayout,
    private loops: LoopMode,
    private transport: ViewTransport,
  ) {}
  stats() {
    return {
      ...this.measurement,
      scratchBytes: Array.from(this.scratch).reduce((n, b) => n + b.size, 0),
    };
  }
  private pipeline(entry: string, indexed: boolean, cached: boolean) {
    const constants = this.transport.constants(indexed, cached);
    const key = JSON.stringify([entry, constants]);
    let task = this.pipelines.get(key);
    if (!task) {
      task = this.device.createComputePipelineAsync({
        layout: this.device.createPipelineLayout({
          bindGroupLayouts: [this.base, this.empty, this.lighting],
        }),
        compute: {
          module: this.device.createShaderModule({
            code: loopSource(this.transport.source(), this.loops),
          }),
          entryPoint: entry,
          constants,
        },
      });
      this.pipelines.set(key, task);
    }
    return task;
  }
  private allocate(size: number, usage: GPUBufferUsageFlags) {
    if (
      size >
      Math.min(this.device.limits.maxBufferSize, this.device.limits.maxStorageBufferBindingSize)
    )
      throw Error('Gather cache exceeds device limits');
    const buffer = this.device.createBuffer({ size, usage });
    this.scratch.add(buffer);
    return buffer;
  }
  async prepare(
    version: number,
    resources: TraceResources,
    lightGroup: GPUBindGroup,
    data: Uint8Array,
    profiling: boolean,
    current: () => boolean,
    first: boolean,
  ) {
    const copy = data.slice();
    const floats = new Float32Array(copy.buffer);
    const ints = new Uint32Array(copy.buffer);
    const width = ints[24] ?? 0;
    const height = ints[25] ?? 0;
    const key = JSON.stringify([
      version,
      width,
      height,
      Array.from(floats.subarray(0, 16)),
      this.transport.viewKey?.(copy),
    ]);
    if (key === this.key && this.buffer) {
      if (first) this.measurement.reused = true;
      return this.buffer;
    }
    const start = performance.now();
    const pipeline = await this.pipeline(this.transport.captureEntry, true, true);
    if (!current() || this.disposed) return null;
    const output = this.allocate(
      width * height * 64,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    );
    const uniform = this.allocate(128, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    try {
      const group = traceGroups(
        this.device,
        this.base,
        { ...resources, uniform, maps: output },
        128,
        1,
      )[0] as GPUBindGroup;
      if (profiling && this.device.features.has('timestamp-query'))
        this.timer ??= new GpuTimer(this.device);
      const timer = profiling ? this.timer : null;
      const tile = this.transport.tile ?? { width, height };
      const count = Math.ceil(width / tile.width) * Math.ceil(height / tile.height);
      let gpuMs: number | null = timer ? 0 : null;
      for (let part = 0; part < count; part++) {
        if (!current() || this.disposed) return null;
        ints[27] = part;
        this.device.queue.writeBuffer(uniform, 0, copy);
        const encoder = this.device.createCommandEncoder();
        const pass = encoder.beginComputePass(
          timer ? { timestampWrites: timer.writes(0, 'compute') } : {},
        );
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.setBindGroup(1, this.emptyGroup);
        pass.setBindGroup(2, lightGroup);
        pass.dispatchWorkgroups(Math.ceil(tile.width / 8), Math.ceil(tile.height / 8), 4);
        pass.end();
        const bytes = timer?.resolveBatch(encoder, 0, 1) ?? 0;
        this.device.queue.submit([encoder.finish()]);
        await this.device.queue.onSubmittedWorkDone();
        if (!current() || this.disposed) return null;
        if (timer && bytes) {
          const values = await timer.read(bytes);
          if (!current() || this.disposed) return null;
          gpuMs = (gpuMs ?? 0) + Number((values[1] ?? 0n) - (values[0] ?? 0n)) / 1e6;
        }
      }
      this.scratch.delete(output);
      this.buffer?.destroy();
      this.buffer = output;
      this.key = key;
      this.bound = null;
      this.groups = [];
      this.measurement = {
        builds: this.measurement.builds + 1,
        bytes: output.size,
        gpuMs,
        wallMs: performance.now() - start,
        reused: false,
        submissions: count,
      };
      return output;
    } finally {
      uniform.destroy();
      this.scratch.delete(uniform);
      if (this.buffer !== output) {
        output.destroy();
        this.scratch.delete(output);
      }
    }
  }
  traceGroups(resources: TraceResources, stride: number, count: number) {
    if (!this.buffer) throw Error('No gathered view');
    const old = this.bound;
    if (
      this.boundBuffer !== this.buffer ||
      this.groups.length !== count ||
      !old ||
      (['geometry', 'sums', 'uniform', 'nodes', 'indices', 'hits'] as const).some(
        (k) => old[k] !== resources[k],
      )
    ) {
      this.bound = resources;
      this.boundBuffer = this.buffer;
      this.groups = traceGroups(
        this.device,
        this.base,
        { ...resources, maps: this.buffer },
        stride,
        count,
      );
    }
    return this.groups;
  }
  async profile(
    resources: TraceResources,
    lightGroup: GPUBindGroup,
    data: Uint8Array,
    indexed: boolean,
    current: () => boolean,
  ) {
    const copy = data.slice();
    const ints = new Uint32Array(copy.buffer);
    const width = ints[24] ?? 0;
    const height = ints[25] ?? 0;
    ints[27] = 0;
    if (!this.transport.profileEntry)
      throw Error('This lighting solver has no gather-only profiler');
    const capture = await this.pipeline('capturePrimary', indexed, false);
    const gather = await this.pipeline(this.transport.profileEntry, indexed, false);
    if (!current() || this.disposed) return null;
    const hits = this.allocate(width * height * 64, GPUBufferUsage.STORAGE);
    const output = this.allocate(width * height * 16, GPUBufferUsage.STORAGE);
    const uniform = this.allocate(128, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    const timer = this.device.features.has('timestamp-query') ? new GpuTimer(this.device) : null;
    try {
      this.device.queue.writeBuffer(uniform, 0, copy);
      const group = traceGroups(
        this.device,
        this.base,
        { ...resources, hits, maps: output, uniform },
        128,
        1,
      )[0] as GPUBindGroup;
      const encoder = this.device.createCommandEncoder();
      const encode = (pipeline: GPUComputePipeline, index: number) => {
        const pass = encoder.beginComputePass(
          timer && index >= 0 ? { timestampWrites: timer.writes(index, 'compute') } : {},
        );
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.setBindGroup(1, this.emptyGroup);
        pass.setBindGroup(2, lightGroup);
        pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
        pass.end();
      };
      encode(capture, -1);
      for (let i = 0; i < 8; i++) encode(gather, i);
      const bytes = timer?.resolveBatch(encoder, 7, 8) ?? 0;
      const started = performance.now();
      this.device.queue.submit([encoder.finish()]);
      await this.device.queue.onSubmittedWorkDone();
      if (!current() || this.disposed) return null;
      let gpu = null;
      if (timer && bytes) {
        const values = await timer.read(bytes);
        if (!current() || this.disposed) return null;
        gpu = summarize(
          Array.from(
            { length: 8 },
            (_, i) => Number((values[i * 8 + 1] ?? 0n) - (values[i * 8] ?? 0n)) / 1e6,
          ),
        );
      }
      return { gpu, repeats: 8, wallMs: performance.now() - started, width, height, indexed };
    } finally {
      timer?.dispose();
      for (const b of [hits, output, uniform]) {
        b.destroy();
        this.scratch.delete(b);
      }
    }
  }
  async read() {
    if (!this.buffer) throw Error('No gathered view');
    const buffer = this.allocate(
      this.buffer.size,
      GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    );
    try {
      const encoder = this.device.createCommandEncoder();
      encoder.copyBufferToBuffer(this.buffer, 0, buffer, 0, buffer.size);
      this.device.queue.submit([encoder.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      return new Float32Array(buffer.getMappedRange()).slice();
    } finally {
      buffer.destroy();
      this.scratch.delete(buffer);
    }
  }
  dispose() {
    this.disposed = true;
    this.key = '';
    this.buffer?.destroy();
    for (const b of this.scratch) b.destroy();
    this.scratch.clear();
    this.timer?.dispose();
    this.pipelines.clear();
    this.groups = [];
    this.bound = null;
  }
}
