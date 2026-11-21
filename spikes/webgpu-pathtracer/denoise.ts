import record from './denoise-record.wgsl?raw';
import { DENOISE_PIXEL, denoiseSource } from './denoise-source.js';
import filter from './denoise.wgsl?raw';
import { type LoopMode, loopSource } from './loop-source.js';
import { GpuTimer } from './timing.js';
import trace from './trace.wgsl?raw';

// Optional resources and pipelines have one owner. Raw sums are never modified here.
export class DiffuseDenoiser {
  readonly layout: GPUBindGroupLayout;
  private pixels: GPUBuffer | null = null;
  private output: GPUBuffer | null = null;
  private raw: GPUBuffer | null = null;
  group: GPUBindGroup | null = null;
  presentation: GPUBindGroup | null = null;
  private filterGroup: GPUBindGroup | null = null;
  private filterPipeline: GPUComputePipeline | null = null;
  private pipelines = new Map<boolean, Promise<GPUComputePipeline>>();
  private timer: GpuTimer | null = null;
  private disposed = false;
  private dispatches = 0;
  private gpuMs: number | null = null;
  private compileMs = 0;
  constructor(
    private readonly device: GPUDevice,
    private readonly base: GPUBindGroupLayout,
    private readonly loops: LoopMode,
  ) {
    this.layout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
  }
  reset() {
    this.dispatches = 0;
    this.gpuMs = null;
    this.compileMs = 0;
  }
  stats() {
    return {
      bytes: (this.pixels?.size ?? 0) + (this.output?.size ?? 0),
      dispatches: this.dispatches,
      gpuMs: this.gpuMs,
      compileMs: this.compileMs,
    };
  }
  get buffer() {
    if (!this.output) throw Error('No filtered output');
    return this.output;
  }
  get guides() {
    if (!this.pixels) throw Error('No denoise guides');
    return this.pixels;
  }
  private tracePipeline(deferred: boolean) {
    let task = this.pipelines.get(deferred);
    if (!task) {
      const module = this.device.createShaderModule({
        code: loopSource(denoiseSource(trace, record), this.loops),
      });
      task = this.device.createComputePipelineAsync({
        layout: this.device.createPipelineLayout({ bindGroupLayouts: [this.base, this.layout] }),
        compute: { module, entryPoint: 'main', constants: { DEFER_PRIMARY: Number(deferred) } },
      });
      this.pipelines.set(deferred, task);
    }
    return task;
  }
  async prepare(
    width: number,
    height: number,
    raw: GPUBuffer,
    uniform: GPUBuffer,
    offset: number,
    presentLayout: GPUBindGroupLayout,
    deferred: boolean,
    paths: boolean,
    current: () => boolean,
  ) {
    const start = performance.now();
    const pipeline = paths ? await this.tracePipeline(deferred) : null;
    if (!current() || this.disposed) return null;
    if (!this.filterPipeline) {
      const module = this.device.createShaderModule({ code: `${DENOISE_PIXEL}\n${filter}` });
      const compiled = await this.device.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'filterDiffuse' },
      });
      if (!current() || this.disposed) return null;
      this.filterPipeline = compiled;
    }
    this.compileMs += performance.now() - start;
    if (this.raw !== raw) {
      const size = width * height * 64;
      if (
        size >
        Math.min(this.device.limits.maxBufferSize, this.device.limits.maxStorageBufferBindingSize)
      )
        throw Error('Denoise guides exceed device limits');
      this.pixels?.destroy();
      this.output?.destroy();
      this.pixels = this.device.createBuffer({
        size,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
      });
      this.output = this.device.createBuffer({
        size: width * height * 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
      });
      this.group = this.device.createBindGroup({
        layout: this.layout,
        entries: [{ binding: 0, resource: { buffer: this.pixels } }],
      });
      const dimensions = { buffer: uniform, offset, size: 16 };
      this.filterGroup = this.device.createBindGroup({
        layout: this.filterPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: raw } },
          { binding: 1, resource: { buffer: this.pixels } },
          { binding: 2, resource: { buffer: this.output } },
          { binding: 3, resource: dimensions },
        ],
      });
      this.presentation = this.device.createBindGroup({
        layout: presentLayout,
        entries: [
          { binding: 0, resource: { buffer: this.output } },
          { binding: 1, resource: dimensions },
        ],
      });
      this.raw = raw;
    }
    return { pipeline, group: this.group as GPUBindGroup };
  }
  encode(encoder: GPUCommandEncoder, width: number, height: number, profiling: boolean) {
    if (!this.filterPipeline || !this.filterGroup) throw Error('Denoiser not prepared');
    if (profiling) this.timer ??= new GpuTimer(this.device);
    const timer = profiling ? this.timer : null;
    const pass = encoder.beginComputePass(
      timer ? { timestampWrites: timer.writes(0, 'compute') } : {},
    );
    pass.setPipeline(this.filterPipeline);
    pass.setBindGroup(0, this.filterGroup);
    pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
    pass.end();
    this.dispatches++;
    return timer?.resolveBatch(encoder, 0, 1) ?? 0;
  }
  async collect(bytes: number, current: () => boolean) {
    if (!bytes || !this.timer || !current()) return;
    const values = await this.timer.read(bytes);
    if (!current() || this.disposed) return;
    const duration = (values[1] as bigint) - (values[0] as bigint);
    if (duration >= 0n) this.gpuMs = (this.gpuMs ?? 0) + Number(duration) / 1e6;
  }
  dispose() {
    this.disposed = true;
    this.pixels?.destroy();
    this.output?.destroy();
    this.timer?.dispose();
    this.pixels = null;
    this.output = null;
    this.raw = null;
    this.group = null;
    this.presentation = null;
    this.filterGroup = null;
    this.pipelines.clear();
  }
}
