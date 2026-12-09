import type { Bvh } from './bvh.js';
import type { TraceResources } from './compute-layout.js';
import { traceGroups } from './compute-layout.js';
import record from './denoise-record.wgsl?raw';
import { denoiseSource } from './denoise-source.js';
import { type LoopMode, loopSource } from './loop-source.js';
import planarSample from './planar-sample.wgsl?raw';
import bake from './surface-probe-bake.wgsl?raw';
import cache from './surface-probe-cache.wgsl?raw';
import {
  type ProbeData,
  buildProbeData,
  probeFaces,
  selectProbeCut,
  vector,
} from './surface-probe-data.js';
import render from './surface-probe-render.wgsl?raw';
import { probeSource } from './surface-probe-source.js';
import { GpuTimer } from './timing.js';
import trace from './trace.wgsl?raw';

const scratchMapBytes = 5 * 16 * 16 * 20 + 16 * 16 * 16;
export class SurfaceProbes {
  private source: { packed: Float32Array<ArrayBuffer>; bvh: Bvh } | null = null;
  private data: ProbeData | null = null;
  private budget = 0;
  private buffer: GPUBuffer | null = null;
  private group: GPUBindGroup | null = null;
  private key = '';
  private readonly layout: GPUBindGroupLayout;
  private readonly empty: GPUBindGroupLayout;
  readonly emptyGroup: GPUBindGroup;
  private tracePipelines = new Map<string, Promise<GPUComputePipeline>>();
  private graphics: GPURenderPipeline | null = null;
  private reducer: GPUComputePipeline | null = null;
  private graphicLayout: GPUBindGroupLayout | null = null;
  private faceLayout: GPUBindGroupLayout | null = null;
  private diskLayout: GPUBindGroupLayout | null = null;
  private timer: GpuTimer | null = null;
  private disposed = false;
  private measurements = {
    reused: false,
    wallMs: 0,
    gpuMs: null as number | null,
    cpuMs: 0,
    compileMs: 0,
    selectedTriangles: 0,
    scratchPeakBytes: 0,
    builds: 0,
  };
  constructor(
    private readonly device: GPUDevice,
    private readonly base: GPUBindGroupLayout,
    private readonly denoiseLayout: GPUBindGroupLayout,
    private readonly loops: LoopMode,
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
    this.data = null;
    this.key = '';
    this.budget = 0;
    this.source = { packed, bvh };
  }
  stats() {
    return {
      ...this.measurements,
      probeCount: this.data?.count ?? 0,
      probeBytes: this.buffer?.size ?? 0,
      proxyCount: this.data?.proxyCount ?? 0,
      sourceTriangles: this.data?.triangleCount ?? 0,
    };
  }
  private tracePipeline(deferred: boolean, denoise: boolean) {
    const key = JSON.stringify([deferred, denoise]);
    let task = this.tracePipelines.get(key);
    if (!task) {
      let source = `${probeSource(trace)}\n${cache}`;
      if (denoise) source = denoiseSource(source, record);
      const module = this.device.createShaderModule({ code: loopSource(source, this.loops) });
      task = this.device.createComputePipelineAsync({
        layout: this.device.createPipelineLayout({
          bindGroupLayouts: [this.base, denoise ? this.denoiseLayout : this.empty, this.layout],
        }),
        compute: { module, entryPoint: 'main', constants: { DEFER_PRIMARY: Number(deferred) } },
      });
      this.tracePipelines.set(key, task);
    }
    return task;
  }
  private async bakePipelines() {
    if (this.graphics && this.reducer) return;
    const module = this.device.createShaderModule({
      code: loopSource(`${trace}\n${cache}\n${render}\n${planarSample}\n${bake}`, this.loops),
    });
    const read = (binding: number, visibility: GPUShaderStageFlags): GPUBindGroupLayoutEntry => ({
      binding,
      visibility,
      buffer: { type: 'read-only-storage' },
    });
    const fragment = GPUShaderStage.FRAGMENT;
    const vertex = GPUShaderStage.VERTEX;
    const graphicLayout = this.device.createBindGroupLayout({
      entries: [
        read(0, fragment | vertex),
        {
          binding: 3,
          visibility: fragment | vertex,
          buffer: { type: 'uniform', minBindingSize: 128 },
        },
        read(4, fragment),
        read(5, fragment),
      ],
    });
    const faceLayout = this.device.createBindGroupLayout({
      entries: [
        read(0, vertex),
        read(1, vertex),
        {
          binding: 2,
          visibility: vertex | fragment,
          buffer: { type: 'uniform', minBindingSize: 80 },
        },
      ],
    });
    const diskLayout = this.device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          texture: { viewDimension: '2d-array', sampleType: 'unfilterable-float' },
        },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      ],
    });
    const graphics = await this.device.createRenderPipelineAsync({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [graphicLayout, faceLayout] }),
      vertex: { module, entryPoint: 'probeVertex' },
      fragment: { module, entryPoint: 'probeFragment', targets: [{ format: 'rgba32float' }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' },
    });
    const reducer = await this.device.createComputePipelineAsync({
      layout: this.device.createPipelineLayout({
        bindGroupLayouts: [this.base, diskLayout, this.layout],
      }),
      compute: { module, entryPoint: 'bakeProbe' },
    });
    if (this.disposed) return;
    this.graphicLayout = graphicLayout;
    this.faceLayout = faceLayout;
    this.diskLayout = diskLayout;
    this.graphics = graphics;
    this.reducer = reducer;
  }
  async prepare(
    budget: number,
    simplified: boolean,
    deferred: boolean,
    resources: TraceResources,
    input: Uint8Array,
    profiling: boolean,
    current: () => boolean,
    denoise: boolean,
    firstBatch = true,
  ) {
    if (!current() || !this.source) return null;
    const compileStart = performance.now();
    const pipeline = await this.tracePipeline(deferred, denoise);
    await this.bakePipelines();
    if (!current() || this.disposed) return null;
    const compileMs = performance.now() - compileStart;
    const raw = input.slice();
    const ints = new Uint32Array(raw.buffer);
    const floats = new Float32Array(raw.buffer);
    ints[27] = 0;
    ints[31] = (ints[31] ?? 0) & 3;
    const key = JSON.stringify([
      Array.from(floats.slice(16, 24)),
      ints[29],
      ints[30],
      ints[31],
      budget,
      simplified,
    ]);
    if (key === this.key) {
      if (firstBatch) this.measurements = { ...this.measurements, reused: true, compileMs };
      return { pipeline, group: this.group as GPUBindGroup };
    }
    this.key = '';
    const started = performance.now();
    let cpuMs = 0;
    if (this.budget !== budget || !this.data) {
      const cpu = performance.now();
      this.data = buildProbeData(this.source.packed, this.source.bvh, budget);
      this.budget = budget;
      cpuMs += performance.now() - cpu;
    }
    const data = this.data;
    this.buffer?.destroy();
    this.buffer = this.device.createBuffer({
      size: Math.max(64, data.cache.byteLength),
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    this.device.queue.writeBuffer(this.buffer, 0, data.cache);
    this.group = this.device.createBindGroup({
      layout: this.layout,
      entries: [{ binding: 0, resource: { buffer: this.buffer } }],
    });
    const result = { pipeline, group: this.group };
    const buffers: GPUBuffer[] = [];
    const textures: GPUTexture[] = [];
    const buffer = (size: number, usage: GPUBufferUsageFlags) => {
      const b = this.device.createBuffer({ size: Math.max(16, size), usage });
      buffers.push(b);
      return b;
    };
    let selectedTriangles = 0;
    let gpuMs: number | null = null;
    let scratchPeakBytes = 0;
    try {
      if (data.count) {
        const uniform = buffer(128, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
        const proxies = buffer(
          data.proxies.byteLength,
          GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        );
        if (data.proxies.length) this.device.queue.writeBuffer(proxies, 0, data.proxies);
        const indices = buffer(
          data.triangleCount * 4,
          GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        );
        const stride =
          Math.ceil(80 / this.device.limits.minUniformBufferOffsetAlignment) *
          this.device.limits.minUniformBufferOffsetAlignment;
        const faces = buffer(stride * 5, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
        const disk = buffer(4096, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
        const color = this.device.createTexture({
          size: [16, 16, 5],
          format: 'rgba32float',
          usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
        });
        textures.push(color);
        const depth = this.device.createTexture({
          size: [16, 16, 5],
          format: 'depth32float',
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
        });
        textures.push(depth);
        scratchPeakBytes =
          scratchMapBytes + proxies.size + indices.size + faces.size + uniform.size;
        const graphics = this.graphics as GPURenderPipeline;
        const graphicsGroup = this.device.createBindGroup({
          layout: this.graphicLayout as GPUBindGroupLayout,
          entries: [
            { binding: 0, resource: { buffer: resources.geometry } },
            { binding: 3, resource: { buffer: uniform } },
            { binding: 4, resource: { buffer: resources.nodes } },
            { binding: 5, resource: { buffer: resources.indices } },
          ],
        });
        const faceGroups = Array.from({ length: 5 }, (_, i) =>
          this.device.createBindGroup({
            layout: this.faceLayout as GPUBindGroupLayout,
            entries: [
              { binding: 0, resource: { buffer: proxies } },
              { binding: 1, resource: { buffer: indices } },
              { binding: 2, resource: { buffer: faces, offset: i * stride, size: 80 } },
            ],
          }),
        );
        const reduceGroup = this.device.createBindGroup({
          layout: this.diskLayout as GPUBindGroupLayout,
          entries: [
            { binding: 0, resource: color.createView({ dimension: '2d-array' }) },
            { binding: 1, resource: { buffer: disk } },
          ],
        });
        const baseGroup = traceGroups(
          this.device,
          this.base,
          { ...resources, uniform },
          128,
          1,
        )[0] as GPUBindGroup;
        if (profiling) this.timer ??= new GpuTimer(this.device);
        const timer = profiling ? this.timer : null;
        const colorViews = Array.from({ length: 5 }, (_, i) =>
          color.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }),
        );
        const depthViews = Array.from({ length: 5 }, (_, i) =>
          depth.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }),
        );
        for (let id = 0; id < data.count; id++) {
          if (!current()) return null;
          const cpu = performance.now();
          const at = 16 + id * 16;
          const p = vector(data.cache, at);
          const n = vector(data.cache, at + 4);
          const g = vector(data.cache, at + 12);
          const origin = p.map((v, j) => v + (g[j] ?? 0) * 0.0004);
          const selected = selectProbeCut(data, vector(origin), n, simplified);
          selectedTriangles += selected.length;
          if (selected.length) this.device.queue.writeBuffer(indices, 0, selected);
          const faceData = new Float32Array((stride * 5) / 4);
          const bounds = new Float32Array(data.bvh.nodes);
          const far =
            Math.max(
              1,
              ...[0, 1, 2].map((j) =>
                Math.max(
                  Math.abs((bounds[j] ?? 0) - (p[j] ?? 0)),
                  Math.abs((bounds[j + 4] ?? 0) - (p[j] ?? 0)),
                ),
              ),
            ) *
              2 +
            1;
          probeFaces(n).forEach((f, i) =>
            faceData.set(
              [...origin, 0, ...f.right, 0, ...f.up, 0, ...f.forward, 0, 0.0001, far, id, i],
              (i * stride) / 4,
            ),
          );
          this.device.queue.writeBuffer(faces, 0, faceData);
          ints[27] = id;
          this.device.queue.writeBuffer(uniform, 0, raw);
          cpuMs += performance.now() - cpu;
          const encoder = this.device.createCommandEncoder();
          for (let i = 0; i < 5; i++) {
            const pass = encoder.beginRenderPass({
              ...(timer && i === 0
                ? { timestampWrites: timer.writes(id, 'compute', true, false) }
                : {}),
              colorAttachments: [
                {
                  view: colorViews[i] as GPUTextureView,
                  loadOp: 'clear',
                  storeOp: 'store',
                  clearValue: { r: 0.025, g: 0.03, b: 0.04, a: 1 },
                },
              ],
              depthStencilAttachment: {
                view: depthViews[i] as GPUTextureView,
                depthLoadOp: 'clear',
                depthStoreOp: 'discard',
                depthClearValue: 1,
              },
            });
            pass.setPipeline(graphics);
            pass.setBindGroup(0, graphicsGroup);
            pass.setBindGroup(1, faceGroups[i] as GPUBindGroup);
            pass.draw(selected.length * 3);
            pass.end();
          }
          const pass = encoder.beginComputePass(
            timer ? { timestampWrites: timer.writes(id, 'compute', false, true) } : {},
          );
          pass.setPipeline(this.reducer as GPUComputePipeline);
          pass.setBindGroup(0, baseGroup);
          pass.setBindGroup(1, reduceGroup);
          pass.setBindGroup(2, result.group);
          pass.dispatchWorkgroups(1);
          pass.end();
          const bytes = timer?.resolveBatch(encoder, id, data.count) ?? 0;
          this.device.queue.submit([encoder.finish()]);
          await this.device.queue.onSubmittedWorkDone();
          if (!current()) return null;
          if (bytes && timer) {
            const values = await timer.read(bytes);
            if (!current()) return null;
            for (let i = 0; i < values.length; i += 8) {
              const a = values[i] as bigint;
              const b = values[i + 1] as bigint;
              if (b >= a) gpuMs = (gpuMs ?? 0) + Number(b - a) / 1e6;
            }
          }
          if (id % 8 === 7) await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
      }
      if (!current()) return null;
      this.key = key;
      this.measurements = {
        reused: false,
        wallMs: performance.now() - started,
        gpuMs,
        cpuMs,
        compileMs,
        selectedTriangles,
        scratchPeakBytes,
        builds: this.measurements.builds + 1,
      };
      return result;
    } finally {
      for (const b of buffers) b.destroy();
      for (const t of textures) t.destroy();
    }
  }
  async read() {
    if (!this.buffer) throw Error('No surface probes');
    const read = this.device.createBuffer({
      size: this.buffer.size,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const encoder = this.device.createCommandEncoder();
      encoder.copyBufferToBuffer(this.buffer, 0, read, 0, this.buffer.size);
      this.device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      return Array.from(new Float32Array(read.getMappedRange()));
    } finally {
      read.destroy();
    }
  }
  dispose() {
    this.disposed = true;
    this.buffer?.destroy();
    this.buffer = null;
    this.source = null;
    this.data = null;
    this.timer?.dispose();
    this.tracePipelines.clear();
  }
}
