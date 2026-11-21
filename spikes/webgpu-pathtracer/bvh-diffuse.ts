import type { Bvh } from './bvh.js';
import { type TraceResources, traceGroups } from './compute-layout.js';
import record from './denoise-record.wgsl?raw';
import { denoiseSource } from './denoise-source.js';
import shader from './diffuse-proxy.wgsl?raw';
import { diffuseSource } from './diffuse-source.js';
import { type IndirectMode, buildDiffuseSummaries } from './diffuse-summary.js';
import { type LoopMode, loopSource } from './loop-source.js';
import { GpuTimer } from './timing.js';
import trace from './trace.wgsl?raw';

export function emptyDiffusePreparation() {
  return { reused: false, wallMs: 0, gpuMs: null as number | null, buildMs: 0, compileMs: 0 };
}
export class BvhDiffuse {
  private source: { packed: Float32Array<ArrayBuffer>; bvh: Bvh } | null = null;
  private buffer: GPUBuffer | null = null;
  private uniform: GPUBuffer | null = null;
  private group: GPUBindGroup | null = null;
  private modules = new Map<boolean, GPUShaderModule>();
  private readonly layout: GPUBindGroupLayout;
  private readonly empty: GPUBindGroupLayout;
  readonly emptyGroup: GPUBindGroup;
  private pipelines = new Map<string, Promise<GPUComputePipeline>>();
  private timer: GpuTimer | null = null;
  private cacheKey = '';
  private eligible = 0;
  private bytes = 0;
  private buildMs = 0;
  constructor(
    private readonly device: GPUDevice,
    private readonly base: GPUBindGroupLayout,
    private readonly loops: LoopMode,
    private readonly denoiseLayout: GPUBindGroupLayout,
  ) {
    this.layout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
    this.empty = device.createBindGroupLayout({ entries: [] });
    this.emptyGroup = device.createBindGroup({ layout: this.empty, entries: [] });
  }
  setGeometry(packed: Float32Array<ArrayBuffer>, bvh: Bvh) {
    this.buffer?.destroy();
    this.buffer = null;
    this.group = null;
    this.cacheKey = '';
    this.source = { packed, bvh };
    this.eligible = 0;
    this.bytes = 0;
    this.buildMs = 0;
  }
  stats() {
    return {
      summaryBytes: this.bytes,
      eligibleNodes: this.eligible,
      retainedCpuBytes: this.source
        ? this.source.packed.byteLength +
          this.source.bvh.nodes.byteLength +
          this.source.bvh.indices.byteLength
        : 0,
    };
  }
  private ensureBuffer(mode: IndirectMode) {
    if (mode === 'bvh-proxies' && this.bytes === 0) {
      if (!this.source) throw Error('Missing diffuse source geometry');
      const start = performance.now();
      const summaries = buildDiffuseSummaries(this.source.packed, this.source.bvh);
      if (
        summaries.data.byteLength >
        Math.min(this.device.limits.maxBufferSize, this.device.limits.maxStorageBufferBindingSize)
      )
        throw Error('Diffuse summaries exceed device limits');
      const buffer = this.device.createBuffer({
        size: summaries.data.byteLength,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      });
      this.device.queue.writeBuffer(buffer, 0, summaries.data);
      this.buffer?.destroy();
      this.buffer = buffer;
      this.group = null;
      this.eligible = summaries.eligible;
      this.bytes = summaries.data.byteLength;
      this.buildMs = performance.now() - start;
    }
    if (!this.buffer)
      this.buffer = this.device.createBuffer({ size: 80, usage: GPUBufferUsage.STORAGE });
    if (!this.group)
      this.group = this.device.createBindGroup({
        layout: this.layout,
        entries: [{ binding: 0, resource: { buffer: this.buffer } }],
      });
  }
  private pipeline(
    kind: 'shade' | 'trace',
    mode: IndirectMode,
    angle: number,
    samples: number,
    deferred: boolean,
    denoise = false,
  ) {
    const key = JSON.stringify(
      kind === 'shade' ? [kind, samples] : [kind, mode, angle, deferred, denoise],
    );
    let task = this.pipelines.get(key);
    if (!task) {
      let module = this.modules.get(denoise);
      if (!module) {
        const source = diffuseSource(trace, shader);
        module = this.device.createShaderModule({
          code: loopSource(denoise ? denoiseSource(source, record) : source, this.loops),
        });
        this.modules.set(denoise, module);
      }
      task = this.device.createComputePipelineAsync({
        layout: this.device.createPipelineLayout({
          bindGroupLayouts: [this.base, denoise ? this.denoiseLayout : this.empty, this.layout],
        }),
        compute: {
          module,
          entryPoint: kind === 'shade' ? 'shadeDiffuseSummaries' : 'main',
          constants:
            kind === 'shade'
              ? { PROXY_LIGHT_SAMPLES: samples }
              : {
                  USE_DIFFUSE_PROXIES: Number(mode === 'bvh-proxies'),
                  PROXY_ANGLE: angle,
                  DEFER_PRIMARY: Number(deferred),
                },
        },
      });
      this.pipelines.set(key, task);
    }
    return task;
  }
  async prepare(
    mode: IndirectMode,
    angle: number,
    samples: number,
    deferred: boolean,
    resources: TraceResources,
    data: Uint8Array,
    profiling: boolean,
    current: () => boolean,
    denoise = false,
  ) {
    if (!current()) return null;
    this.ensureBuffer(mode);
    const compilation = performance.now();
    const pipeline = await this.pipeline('trace', mode, angle, samples, deferred, denoise);
    const shade =
      mode === 'bvh-proxies' ? await this.pipeline('shade', mode, angle, samples, false) : null;
    const compileMs = performance.now() - compilation;
    if (!current()) return null;
    const result = {
      pipeline,
      group: this.group as GPUBindGroup,
      preparation: { ...emptyDiffusePreparation(), buildMs: this.buildMs, compileMs },
    };
    if (!shade) return result;
    const copy = data.slice();
    const ints = new Uint32Array(copy.buffer);
    ints[27] = 0;
    ints[31] = (ints[31] as number) & 3;
    const floats = new Float32Array(copy.buffer);
    const key = JSON.stringify([
      Array.from(floats.slice(16, 24)),
      ints[29],
      ints[30],
      ints[31],
      samples,
    ]);
    if (key === this.cacheKey) {
      result.preparation.reused = true;
      return result;
    }
    this.cacheKey = '';
    this.uniform ??= this.device.createBuffer({
      size: 128,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.device.queue.writeBuffer(this.uniform, 0, copy);
    const group = traceGroups(
      this.device,
      this.base,
      { ...resources, uniform: this.uniform },
      128,
      1,
    )[0] as GPUBindGroup;
    if (profiling) this.timer ??= new GpuTimer(this.device);
    const timer = profiling ? this.timer : null;
    const started = performance.now();
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginComputePass(
      timer ? { timestampWrites: timer.writes(0, 'compute') } : {},
    );
    pass.setPipeline(shade);
    pass.setBindGroup(0, group);
    pass.setBindGroup(1, this.emptyGroup);
    pass.setBindGroup(2, result.group);
    pass.dispatchWorkgroups(Math.ceil((this.source?.bvh.nodeCount ?? 0) / 64));
    pass.end();
    const bytes = timer?.resolveBatch(encoder, 0, 1) ?? 0;
    this.device.queue.submit([encoder.finish()]);
    await this.device.queue.onSubmittedWorkDone();
    if (!current()) return null;
    if (timer && bytes) {
      const values = await timer.read(bytes);
      if (!current()) return null;
      const duration = (values[1] as bigint) - (values[0] as bigint);
      if (duration >= 0n) result.preparation.gpuMs = Number(duration) / 1e6;
    }
    result.preparation.wallMs = performance.now() - started;
    this.cacheKey = key;
    return result;
  }
  dispose() {
    this.source = null;
    this.buffer?.destroy();
    this.uniform?.destroy();
    this.timer?.dispose();
    this.pipelines.clear();
  }
}
