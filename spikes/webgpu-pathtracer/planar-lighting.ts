import type { TraceResources } from './compute-layout.js';
import record from './denoise-record.wgsl?raw';
import { denoiseSource } from './denoise-source.js';
import prefix from './first-diffuse.wgsl?raw';
import { type LoopMode, loopSource } from './loop-source.js';
import lighting from './planar-light.wgsl?raw';
import { planarMirrors } from './planar-mirrors.js';
import sample from './planar-sample.wgsl?raw';
import { planarSource } from './planar-source.js';
import trace from './trace.wgsl?raw';
import { ViewIrradianceCache } from './view-irradiance-cache.js';

export class PlanarLighting {
  private buffer: GPUBuffer | null = null;
  private group: GPUBindGroup | null = null;
  private version = 0;
  private key = '';
  private samples = 4;
  private count = 0;
  private active = false;
  private readonly layout: GPUBindGroupLayout;
  private readonly empty: GPUBindGroupLayout;
  readonly emptyGroup: GPUBindGroup;
  private readonly view: ViewIrradianceCache;
  private pipelines = new Map<string, Promise<GPUComputePipeline>>();
  constructor(
    private device: GPUDevice,
    private base: GPUBindGroupLayout,
    private denoiseLayout: GPUBindGroupLayout,
    private loops: LoopMode,
  ) {
    this.layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      ],
    });
    this.empty = device.createBindGroupLayout({ entries: [] });
    this.emptyGroup = device.createBindGroup({ layout: this.empty, entries: [] });
    this.view = new ViewIrradianceCache(
      device,
      base,
      this.empty,
      this.emptyGroup,
      this.layout,
      loops,
      {
        source: () => this.source(false),
        constants: () => ({ PLANAR_LIGHT_SAMPLES: this.samples }),
        captureEntry: 'cachePlanarLighting',
        tile: { width: 64, height: 8 },
      },
    );
  }
  private source(oneBounce: boolean, denoise = false) {
    const transport = planarSource(trace, oneBounce);
    return `${denoise ? denoiseSource(transport, record) : transport}\n${sample}\n${prefix}\n${lighting}`;
  }
  setGeometry(packed: Float32Array, firstTriangle = 0) {
    const groups = planarMirrors(packed, firstTriangle);
    this.count = groups.length;
    const data = new Float32Array((1 + groups.length * 3) * 4);
    data[0] = groups.length;
    groups.forEach((m, i) =>
      data.set([...m.p, m.first, ...m.n, m.last, ...m.color, 0], 4 + i * 12),
    );
    this.buffer?.destroy();
    this.buffer = this.device.createBuffer({
      size: data.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this.device.queue.writeBuffer(this.buffer, 0, data);
    this.group = this.device.createBindGroup({
      layout: this.layout,
      entries: [{ binding: 0, resource: { buffer: this.buffer } }],
    });
    this.key = '';
    this.version++;
  }
  stats() {
    return { planes: this.count, samples: this.samples, active: this.active, ...this.view.stats() };
  }
  async prepare(
    mode: string,
    budget: number,
    oneBounce: boolean,
    denoise: boolean,
    resources: TraceResources,
    data: Uint8Array,
    profiling: boolean,
    current: () => boolean,
    first: boolean,
  ) {
    this.samples = budget;
    if (!this.group || !this.count) throw Error('Planar lighting requires finite planar mirrors');
    const cached = mode === 'planar-cached' || mode === 'planar-cached-only';
    const use = mode !== 'planar-paths' && mode !== 'planar-reference-only';
    const key = JSON.stringify([mode, budget, oneBounce, denoise]);
    let task = this.pipelines.get(key);
    if (!task) {
      const source = this.source(oneBounce, denoise);
      task = this.device.createComputePipelineAsync({
        layout: this.device.createPipelineLayout({
          bindGroupLayouts: [this.base, denoise ? this.denoiseLayout : this.empty, this.layout],
        }),
        compute: {
          module: this.device.createShaderModule({ code: loopSource(source, this.loops) }),
          entryPoint: 'main',
          constants: {
            USE_PLANAR: Number(use),
            CACHE_PLANAR: Number(cached),
            PLANAR_ONLY: Number(mode.endsWith('only')),
            PLANAR_LIGHT_SAMPLES: budget,
          },
        },
      });
      this.pipelines.set(key, task);
    }
    const pipeline = await task;
    if (!current()) return null;
    const canContribute = (new Uint32Array(data.slice().buffer)[28] ?? 0) >= 3;
    this.active = cached && canContribute;
    if (cached && canContribute) {
      const copy = data.slice();
      const f = new Float32Array(copy.buffer);
      const u = new Uint32Array(copy.buffer);
      const world = JSON.stringify([Array.from(f.subarray(16, 24)), u[29], u[30], budget]);
      if (world !== this.key) {
        this.key = world;
        this.version++;
      }
      const maps = await this.view.prepare(
        this.version,
        resources,
        this.group,
        data,
        profiling,
        current,
        first,
      );
      if (!maps) return null;
    }
    return { pipeline, group: this.group, primaryMaps: cached && canContribute };
  }
  viewGroups(resources: TraceResources, stride: number, count: number) {
    return this.view.traceGroups(resources, stride, count);
  }
  async read() {
    return await this.view.read();
  }
  dispose() {
    this.buffer?.destroy();
    this.view.dispose();
    this.pipelines.clear();
  }
}
