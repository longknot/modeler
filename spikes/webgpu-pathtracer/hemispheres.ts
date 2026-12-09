import type { Bvh } from './bvh.js';
import { type TraceResources, traceGroups } from './compute-layout.js';
import prefix from './first-diffuse.wgsl?raw';
import {
  HEMISPHERE_CHUNK_SLOTS,
  type HemisphereChunkStats,
  type HemisphereDispatch,
  packHemisphereParameters,
  runHemisphereChunks,
  sumHemisphereTimes,
} from './hemisphere-chunks.js';
import {
  type HemisphereData,
  type HemisphereGeometry,
  buildHemisphereGeometry,
} from './hemisphere-data.js';
import {
  type HemisphereProjection,
  type HemisphereVisibility,
  buildPyramidGrid,
  hemisphereRayBatchSize,
} from './hemisphere-projection.js';
import pyramidShaders from './hemisphere-pyramid.wgsl?raw';
import rayShaders from './hemisphere-rays.wgsl?raw';
import { buildHemisphereSecondary } from './hemisphere-secondary.js';
import {
  hemisphereCenterCamera,
  hemisphereModules,
  hemispherePhotonSource,
  hemispherePyramidModules,
  hemisphereRayModule,
  hemisphereSource,
} from './hemisphere-source.js';
import shaders from './hemisphere.wgsl?raw';
import { type LoopMode, loopSource } from './loop-source.js';
import photons from './photon-cache.wgsl?raw';
import { GpuTimer } from './timing.js';
import trace from './trace.wgsl?raw';

const BATCH = 64;
export class Hemispheres {
  private source: { packed: Float32Array<ArrayBuffer>; bvh: Bvh; firstMirror: number } | null =
    null;
  private geometry: { key: string; data: HemisphereData; tree: Uint32Array<ArrayBuffer> } | null =
    null;
  private sourceKey = '';
  private viewKey = '';
  private secondaryBuffer: GPUBuffer | null = null;
  private treeKey = '';
  private sourceBuffer: GPUBuffer | null = null;
  private view: GPUBuffer | null = null;
  private disposed = false;
  private scratch = new Set<GPUBuffer>();
  private textures = new Set<GPUTexture>();
  private pipelines = new Map<
    boolean,
    Promise<{
      light: GPUComputePipeline;
      capture: GPUComputePipeline;
      reduce: GPUComputePipeline;
    }>
  >();
  private readonly baseBake: GPUBindGroupLayout;
  private readonly working: GPUBindGroupLayout;
  private readonly rasterGroup: GPUBindGroupLayout;
  private readonly reduceGroup: GPUBindGroupLayout;
  private readonly reduceEntries: GPUBindGroupLayoutEntry[];
  private pyramidReduceGroup: GPUBindGroupLayout | null = null;
  private rayGroup: GPUBindGroupLayout | null = null;
  private rayPipelines = new Map<boolean, Promise<GPUComputePipeline>>();
  private pyramidReducers = new Map<boolean, Promise<GPUComputePipeline>>();
  private readonly photonLayout: GPUBindGroupLayout;
  private readonly empty: GPUBindGroupLayout;
  readonly emptyGroup: GPUBindGroup;
  private readonly emptyPhotons: GPUBuffer;
  private renders = new Map<boolean, Promise<GPUComputePipeline>>();
  private rasters = new Map<'legacy' | 'coverage' | 'pyramid', Promise<GPURenderPipeline>>();
  private timer: GpuTimer | null = null;
  private measurement = {
    phase: 'idle',
    completedBatches: 0,
    sourceBuilds: 0,
    viewBuilds: 0,
    sourceReused: false,
    viewReused: false,
    sourceCpuMs: 0,
    sourceWallMs: 0,
    sourceGpuMs: null as number | null,
    sourceDispatches: 0,
    sourceSubmissions: 0,
    sourceReadbacks: 0,
    mapWallMs: 0,
    mapGpuMs: null as number | null,
    compileMs: 0,
    submissions: 0,
    dispatches: 0,
    readbacks: 0,
    scratchPeakBytes: 0,
  };
  constructor(
    private device: GPUDevice,
    private base: GPUBindGroupLayout,
    private loops: LoopMode,
  ) {
    const read = (binding: number, visibility: GPUShaderStageFlags): GPUBindGroupLayoutEntry => ({
      binding,
      visibility,
      buffer: { type: 'read-only-storage' },
    });
    const uniform = (
      binding: number,
      visibility: GPUShaderStageFlags,
    ): GPUBindGroupLayoutEntry => ({ binding, visibility, buffer: { type: 'uniform' } });
    const write = (binding: number): GPUBindGroupLayoutEntry => ({
      binding,
      visibility: GPUShaderStage.COMPUTE,
      buffer: { type: 'storage' },
    });
    const C = GPUShaderStage.COMPUTE;
    const VF = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    this.empty = device.createBindGroupLayout({ entries: [] });
    this.emptyGroup = device.createBindGroup({ layout: this.empty, entries: [] });
    this.baseBake = device.createBindGroupLayout({
      entries: [read(0, C), uniform(3, C | VF), read(4, C), read(5, C), write(7)],
    });
    this.working = device.createBindGroupLayout({ entries: [write(0), write(1), uniform(3, C)] });
    this.rasterGroup = device.createBindGroupLayout({
      entries: [read(0, VF), read(1, VF), uniform(3, VF)],
    });
    this.reduceEntries = [
      write(0),
      write(1),
      read(4, C),
      { binding: 2, visibility: C, texture: { sampleType: 'unfilterable-float' } },
      uniform(3, C),
    ];
    this.reduceGroup = device.createBindGroupLayout({ entries: this.reduceEntries });
    this.photonLayout = device.createBindGroupLayout({ entries: [read(0, C)] });
    this.emptyPhotons = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
  }
  setGeometry(packed: Float32Array<ArrayBuffer>, bvh: Bvh, firstMirror = Number.POSITIVE_INFINITY) {
    this.source = { packed, bvh, firstMirror };
    this.treeKey = '';
    this.geometry = null;
    this.sourceKey = '';
    this.viewKey = '';
  }
  stats() {
    return {
      ...this.measurement,
      sourceTriangles: this.geometry?.data.sourceTriangles ?? 0,
      diffusePatches: this.geometry?.data.diffusePatches ?? 0,
      mirrorProxies: this.geometry?.data.mirrorProxies ?? 0,
      collapsedClusters: this.geometry?.data.collapsedClusters ?? 0,
      sourceBytes: (this.sourceBuffer?.size ?? 0) + (this.secondaryBuffer?.size ?? 0),
      secondaryBytes: this.secondaryBuffer?.size ?? 0,
      viewBytes: this.view?.size ?? 0,
      scratchBytes: Array.from(this.scratch).reduce((n, b) => n + b.size, 0),
    };
  }
  private allocate(size: number, usage: GPUBufferUsageFlags) {
    if (
      size >
      Math.min(this.device.limits.maxBufferSize, this.device.limits.maxStorageBufferBindingSize)
    )
      throw Error('Hemisphere buffer exceeds device limits');
    const b = this.device.createBuffer({ size: Math.max(16, size), usage });
    this.scratch.add(b);
    return b;
  }
  private async compile(
    usePhotons: boolean,
    isolate = false,
    projection: HemisphereProjection = 'cube',
    visibility: HemisphereVisibility = 'raster',
  ) {
    const rays = visibility === 'rays';
    if (rays && projection !== 'pyramid')
      throw Error('Ray hemisphere visibility requires pyramid projection');
    const pyramid = projection === 'pyramid';
    const coverage = projection === 'fisheye-bounds';
    const rasterKey = pyramid ? 'pyramid' : coverage ? 'coverage' : 'legacy';
    if (!rays && !this.device.features.has('clip-distances'))
      throw Error('Hemisphere raster maps require WebGPU clip-distances');
    let codes: ReturnType<typeof hemisphereModules> | undefined;
    const modules = () => {
      if (codes) return codes;
      const shared = `${hemisphereCenterCamera(trace)}\n${prefix}\n${hemispherePhotonSource(photons)}\n`;
      codes = hemisphereModules(shared, shaders);
      return codes;
    };
    let pyramidCodes: ReturnType<typeof hemisphereModules> | undefined;
    const pyramidModules = () => {
      pyramidCodes ??= hemispherePyramidModules(modules(), pyramidShaders);
      return pyramidCodes;
    };
    let task = this.pipelines.get(usePhotons);
    if (!task) {
      const module = this.device.createShaderModule({
        code: loopSource(modules().compute, this.loops),
      });
      const constants = { HEMI_PHOTONS: Number(usePhotons), MESH_PHOTONS: 1, INDEXED_GATHER: 1 };
      const compute = (entryPoint: string, layout: GPUBindGroupLayout) =>
        this.device.createComputePipelineAsync({
          layout: this.device.createPipelineLayout({
            bindGroupLayouts: [this.baseBake, layout, this.photonLayout],
          }),
          compute: {
            module,
            entryPoint,
            constants,
          },
        });
      task = Promise.all([
        compute('lightHemiPatches', this.working),
        compute('captureHemiReceivers', this.working),
        compute('reduceHemiMaps', this.reduceGroup),
      ]).then(([light, capture, reduce]) => ({
        light,
        capture,
        reduce,
      }));
      this.pipelines.set(usePhotons, task);
    }
    let raster = rays ? undefined : this.rasters.get(rasterKey);
    if (!rays && !raster) {
      const rasterModule = this.device.createShaderModule({
        code: loopSource(
          `enable clip_distances;\n${pyramid ? pyramidModules().raster : modules().raster}`,
          this.loops,
        ),
      });
      const constants = { HEMI_COVERAGE: Number(coverage) };
      raster = this.device.createRenderPipelineAsync({
        layout: this.device.createPipelineLayout({
          bindGroupLayouts: [this.baseBake, this.rasterGroup],
        }),
        vertex: {
          module: rasterModule,
          entryPoint: pyramid ? 'hemiPyramidVertex' : 'hemiVertex',
          constants,
        },
        fragment: {
          module: rasterModule,
          entryPoint: coverage ? 'hemiCoverageFragment' : 'hemiFragment',
          constants,
          targets: [{ format: 'rgba32float' }],
        },
        primitive: { topology: 'triangle-list', cullMode: 'none' },
        depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' },
      });
      this.rasters.set(rasterKey, raster);
    }
    let pyramidReducer: Promise<GPUComputePipeline> | undefined;
    if (pyramid && !rays) {
      this.pyramidReduceGroup ??= this.device.createBindGroupLayout({
        entries: [
          ...this.reduceEntries,
          { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
        ],
      });
      const layout = this.pyramidReduceGroup;
      pyramidReducer = this.pyramidReducers.get(usePhotons);
      if (!pyramidReducer) {
        pyramidReducer = this.device.createComputePipelineAsync({
          layout: this.device.createPipelineLayout({
            bindGroupLayouts: [this.baseBake, layout, this.photonLayout],
          }),
          compute: {
            module: this.device.createShaderModule({
              code: loopSource(pyramidModules().compute, this.loops),
            }),
            entryPoint: 'reduceHemiMaps',
            constants: { HEMI_PHOTONS: Number(usePhotons), MESH_PHOTONS: 1, INDEXED_GATHER: 1 },
          },
        });
        this.pyramidReducers.set(usePhotons, pyramidReducer);
      }
    }
    let rayPipeline: Promise<GPUComputePipeline> | undefined;
    if (rays) {
      this.rayGroup ??= this.device.createBindGroupLayout({
        entries: [
          ...this.reduceEntries.filter((e) => e.binding !== 2),
          { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
        ],
      });
      rayPipeline = this.rayPipelines.get(usePhotons);
      if (!rayPipeline) {
        rayPipeline = this.device.createComputePipelineAsync({
          layout: this.device.createPipelineLayout({
            bindGroupLayouts: [this.baseBake, this.rayGroup, this.photonLayout],
          }),
          compute: {
            module: this.device.createShaderModule({
              code: loopSource(
                hemisphereRayModule(modules(), pyramidShaders, shaders, rayShaders),
                this.loops,
              ),
            }),
            entryPoint: 'traceHemiRays',
            constants: { HEMI_PHOTONS: Number(usePhotons), MESH_PHOTONS: 1, INDEXED_GATHER: 1 },
          },
        });
        this.rayPipelines.set(usePhotons, rayPipeline);
      }
    }
    let render = this.renders.get(isolate);
    if (!render) {
      render = this.device.createComputePipelineAsync({
        layout: this.device.createPipelineLayout({
          bindGroupLayouts: [this.base, this.empty, this.empty],
        }),
        compute: {
          module: this.device.createShaderModule({
            code: loopSource(hemisphereSource(trace), this.loops),
          }),
          entryPoint: 'main',
          constants: { HEMISPHERE_ISOLATE: Number(isolate) },
        },
      });
      this.renders.set(isolate, render);
    }
    const compute = await task;
    return {
      ...compute,
      reduce: pyramidReducer ? await pyramidReducer : compute.reduce,
      raster: raster ? await raster : null,
      ray: rayPipeline ? await rayPipeline : null,
      render: await render,
    };
  }
  async prepare(
    size: number,
    mode: HemisphereGeometry,
    extent: number,
    world: { buffer: GPUBuffer; version: number } | null,
    resources: TraceResources,
    input: Uint8Array,
    profiling: boolean,
    current: () => boolean,
    first: boolean,
    projection: HemisphereProjection = 'cube',
    secondary = false,
    originalNormals = false,
    isolate = false,
    visibility: HemisphereVisibility = 'raster',
    batched = true,
  ) {
    if (!this.source || !current() || this.disposed) return null;
    this.measurement.phase = 'compile';
    const started = performance.now();
    const rays = visibility === 'rays';
    const pipelines = await this.compile(world !== null, isolate, projection, visibility);
    if (!current() || this.disposed) return null;
    const compileMs = performance.now() - started;
    const raw = input.slice();
    const ints = new Uint32Array(raw.buffer);
    const floats = new Float32Array(raw.buffer);
    const geometryKey = JSON.stringify([mode, mode === 'source' ? 0 : extent, originalNormals]);
    const sourceKey = JSON.stringify([
      geometryKey,
      Array.from(floats.slice(16, 24)),
      ints[29],
      ints[30],
      ints[31],
      world?.version ?? -1,
    ]);
    const viewKey = JSON.stringify([
      sourceKey,
      size,
      projection,
      ...(rays ? ['rays'] : []),
      ...(batched ? ['batched'] : []),
      secondary,
      Array.from(floats.slice(0, 16)),
      ints[24],
      ints[25],
      ints[28],
    ]);
    if (viewKey === this.viewKey && this.view) {
      this.measurement.phase = 'complete';
      if (first)
        this.measurement = {
          ...this.measurement,
          sourceReused: true,
          viewReused: true,
          compileMs,
          phase: 'complete',
        };
      return { pipeline: pipelines.render, group: this.emptyGroup, primaryMaps: true as const };
    }
    const width = ints[24] ?? 0;
    const height = ints[25] ?? 0;
    const total = width * height;
    const compact = projection !== 'cube';
    const pyramid = projection === 'pyramid';
    const fisheye = projection === 'fisheye' || projection === 'fisheye-bounds';
    const columns = compact ? 8 : 20;
    const rows = compact ? 8 : 16;
    const owned: GPUBuffer[] = [];
    const tex: GPUTexture[] = [];
    const allocate = (size: number, usage: GPUBufferUsageFlags) => {
      const b = this.allocate(size, usage);
      owned.push(b);
      return b;
    };
    try {
      const uniform = allocate(128, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
      const slots = batched ? HEMISPHERE_CHUNK_SLOTS : 1;
      const alignment = this.device.limits.minUniformBufferOffsetAlignment;
      const parameterStride = Math.ceil(48 / alignment) * alignment;
      const parameters = allocate(
        parameterStride * slots,
        GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      );
      const parameterBinding = (slot: number): GPUBufferBinding => ({
        buffer: parameters,
        offset: parameterStride * slot,
        size: 48,
      });
      const groups = (layout: GPUBindGroupLayout, entries: GPUBindGroupEntry[]) =>
        Array.from({ length: slots }, (_, slot) =>
          this.device.createBindGroup({
            layout,
            entries: [...entries, { binding: 3, resource: parameterBinding(slot) }],
          }),
        );
      const receivers = allocate(total * 48, GPUBufferUsage.STORAGE);
      const output = allocate(total * 32, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
      const grid = pyramid
        ? allocate(4096, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST)
        : null;
      if (grid) this.device.queue.writeBuffer(grid, 0, buildPyramidGrid(size));
      let pending: GPUBuffer | null = null;
      this.device.queue.writeBuffer(uniform, 0, raw);
      const baseGroup = this.device.createBindGroup({
        layout: this.baseBake,
        entries: [
          { binding: 0, resource: { buffer: resources.geometry } },
          { binding: 3, resource: { buffer: uniform } },
          { binding: 4, resource: { buffer: resources.nodes } },
          { binding: 5, resource: { buffer: resources.indices } },
          { binding: 7, resource: { buffer: output } },
        ],
      });
      const photonGroup = this.device.createBindGroup({
        layout: this.photonLayout,
        entries: [{ binding: 0, resource: { buffer: world?.buffer ?? this.emptyPhotons } }],
      });
      const sourceReused = sourceKey === this.sourceKey && this.sourceBuffer !== null;
      const sourceStarted = performance.now();
      let sourceCpuMs = 0;
      let sourceGpuMs: null | number = null;
      if (!sourceReused) {
        if (this.geometry?.key !== geometryKey) {
          const cpu = performance.now();
          const data = await buildHemisphereGeometry(
            this.source.packed,
            this.source.bvh,
            mode,
            extent,
            () => current() && !this.disposed,
            originalNormals,
            mode === 'source'
              ? Math.floor(
                  Math.min(
                    this.device.limits.maxBufferSize,
                    this.device.limits.maxStorageBufferBindingSize,
                  ) / 240,
                )
              : 200000,
          );
          if (!data || !current() || this.disposed) return null;
          const extra = buildHemisphereSecondary(
            data.patches,
            this.source.packed,
            this.source.firstMirror,
          );
          this.geometry = { key: geometryKey, data, tree: extra.tree };
          sourceCpuMs = performance.now() - cpu;
        }
        const data = this.geometry?.data;
        if (!data) throw Error('Missing hemisphere geometry');
        pending = allocate(
          data.patches.byteLength,
          GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
        );
        if (data.patches.length) this.device.queue.writeBuffer(pending, 0, data.patches);
      }
      const patches = pending ?? this.sourceBuffer;
      if (!patches || !this.geometry) throw Error('Missing hemisphere geometry');
      const patchCount = this.geometry.data.patches.length / 60;
      const working = this.device.createBindGroup({
        layout: this.working,
        entries: [
          { binding: 0, resource: { buffer: patches } },
          { binding: 1, resource: { buffer: receivers } },
          { binding: 3, resource: parameterBinding(0) },
        ],
      });
      if (profiling && this.device.features.has('timestamp-query'))
        this.timer ??= new GpuTimer(this.device);
      const timer = profiling ? this.timer : null;
      const submit = async (encoder: GPUCommandEncoder, timed: boolean, count = 1) => {
        const bytes = timed ? (timer?.resolveBatch(encoder, count - 1, count) ?? 0) : 0;
        this.device.queue.submit([encoder.finish()]);
        await this.device.queue.onSubmittedWorkDone();
        if (!current() || this.disposed) return null;
        if (bytes && timer) {
          const v = await timer.read(bytes);
          if (!current() || this.disposed) return null;
          return { gpuMs: sumHemisphereTimes(v, count), readbacks: 1 };
        }
        return { gpuMs: null, readbacks: 0 };
      };
      const params = (firstReceiver: number, count: number, sourceOffset = 0) =>
        new Uint32Array([
          firstReceiver,
          count,
          size,
          patchCount,
          columns,
          rows,
          columns * size,
          rows * size,
          sourceOffset,
          projection === 'fisheye-bounds' ? 2 : +fisheye,
          +secondary,
          +originalNormals,
        ]);
      const chunks = async (
        total: number,
        step: number,
        values: (entry: HemisphereDispatch) => Uint32Array<ArrayBuffer>,
        encode: (encoder: GPUCommandEncoder, entry: HemisphereDispatch) => void,
        progress?: (stats: HemisphereChunkStats) => void,
      ) =>
        runHemisphereChunks({
          total,
          step,
          batched,
          current: () => current() && !this.disposed,
          ...(progress ? { progress } : {}),
          yield: () => new Promise<void>((r) => setTimeout(r, 0)),
          submit: async (entries) => {
            const start = performance.now();
            this.device.queue.writeBuffer(
              parameters,
              0,
              packHemisphereParameters(entries, parameterStride, values),
            );
            const encoder = this.device.createCommandEncoder();
            for (const entry of entries) encode(encoder, entry);
            const result = await submit(encoder, true, entries.length);
            return result ? { ...result, elapsedMs: performance.now() - start } : null;
          },
        });
      if (pending) {
        const samples = allocate(
          Math.max(48, this.geometry.data.samples.byteLength),
          GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        );
        if (this.geometry.data.samples.length)
          this.device.queue.writeBuffer(samples, 0, this.geometry.data.samples);
        this.measurement = {
          ...this.measurement,
          phase: 'source',
          sourceDispatches: 0,
          sourceSubmissions: 0,
          sourceReadbacks: 0,
        };
        const lighting = groups(this.working, [
          { binding: 0, resource: { buffer: patches } },
          { binding: 1, resource: { buffer: samples } },
        ]);
        const sourceRun = await chunks(
          patchCount,
          256,
          (e) => params(0, 0, e.offset),
          (encoder, e) => {
            const pass = encoder.beginComputePass(
              timer ? { timestampWrites: timer.writes(e.slot, 'compute') } : {},
            );
            pass.setPipeline(pipelines.light);
            pass.setBindGroup(0, baseGroup);
            pass.setBindGroup(1, lighting[e.slot]);
            pass.setBindGroup(2, photonGroup);
            pass.dispatchWorkgroups(4);
            pass.end();
          },
          (stats) => {
            this.measurement.sourceDispatches = stats.dispatches;
            this.measurement.sourceSubmissions = stats.submissions;
            this.measurement.sourceReadbacks = stats.readbacks;
          },
        );
        if (!sourceRun) return null;
        sourceGpuMs = sourceRun.gpuMs;
        if (!current() || this.disposed) return null;
        this.sourceBuffer?.destroy();
        this.sourceBuffer = pending;
        this.scratch.delete(pending);
        pending = null;
        this.sourceKey = sourceKey;
        this.measurement = {
          ...this.measurement,
          sourceBuilds: this.measurement.sourceBuilds + 1,
          sourceCpuMs,
          sourceGpuMs,
          sourceWallMs: performance.now() - sourceStarted,
        };
      }
      if (this.treeKey !== geometryKey || !this.secondaryBuffer) {
        const next = allocate(
          this.geometry.tree.byteLength,
          GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        );
        this.device.queue.writeBuffer(next, 0, this.geometry.tree);
        this.secondaryBuffer?.destroy();
        this.secondaryBuffer = next;
        this.scratch.delete(next);
        this.treeKey = geometryKey;
      }
      const sourceWallMs = this.measurement.sourceWallMs;
      const mapStarted = performance.now();
      this.measurement.phase = 'maps';
      this.measurement.completedBatches = 0;
      this.measurement.dispatches = 0;
      this.measurement.submissions = 0;
      this.measurement.readbacks = 0;
      const capture = this.device.createCommandEncoder();
      const cp = capture.beginComputePass();
      cp.setPipeline(pipelines.capture);
      cp.setBindGroup(0, baseGroup);
      cp.setBindGroup(1, working);
      cp.setBindGroup(2, photonGroup);
      cp.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
      cp.end();
      if ((await submit(capture, false)) === null) return null;
      let encode: (encoder: GPUCommandEncoder, entry: HemisphereDispatch) => void;
      if (rays) {
        const pipeline = pipelines.ray;
        if (!pipeline || !this.rayGroup || !grid) throw Error('Missing hemisphere ray pipeline');
        const group = groups(this.rayGroup, [
          { binding: 0, resource: { buffer: patches } },
          { binding: 1, resource: { buffer: receivers } },
          { binding: 4, resource: { buffer: this.secondaryBuffer as GPUBuffer } },
          { binding: 5, resource: { buffer: grid } },
        ]);
        encode = (encoder, entry) => {
          const pass = encoder.beginComputePass(
            timer ? { timestampWrites: timer.writes(entry.slot, 'compute', true, true) } : {},
          );
          pass.setPipeline(pipeline);
          pass.setBindGroup(0, baseGroup);
          pass.setBindGroup(1, group[entry.slot]);
          pass.setBindGroup(2, photonGroup);
          pass.dispatchWorkgroups(entry.count);
          pass.end();
        };
      } else {
        const rasterPipeline = pipelines.raster;
        if (!rasterPipeline) throw Error('Missing hemisphere raster pipeline');
        const color = this.device.createTexture({
          size: [columns * size, rows * size],
          format: 'rgba32float',
          usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
        });
        tex.push(color);
        this.textures.add(color);
        const depth = this.device.createTexture({
          size: [columns * size, rows * size],
          format: 'depth32float',
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
        });
        tex.push(depth);
        this.textures.add(depth);
        const raster = groups(this.rasterGroup, [
          { binding: 0, resource: { buffer: patches } },
          { binding: 1, resource: { buffer: receivers } },
        ]);
        const reducer = groups(
          pyramid ? (this.pyramidReduceGroup as GPUBindGroupLayout) : this.reduceGroup,
          [
            { binding: 0, resource: { buffer: patches } },
            { binding: 4, resource: { buffer: this.secondaryBuffer as GPUBuffer } },
            { binding: 1, resource: { buffer: receivers } },
            { binding: 2, resource: color.createView() },
            ...(grid ? [{ binding: 5, resource: { buffer: grid } }] : []),
          ],
        );
        const colorView = color.createView();
        const depthView = depth.createView();
        encode = (encoder, entry) => {
          const rp = encoder.beginRenderPass({
            ...(timer ? { timestampWrites: timer.writes(entry.slot, 'compute', true, false) } : {}),
            colorAttachments: [
              {
                view: colorView,
                loadOp: 'clear',
                storeOp: 'store',
                clearValue: { r: 0.025, g: 0.03, b: 0.04, a: 1 },
              },
            ],
            depthStencilAttachment: {
              view: depthView,
              depthLoadOp: 'clear',
              depthStoreOp: 'discard',
              depthClearValue: 0,
            },
          });
          rp.setPipeline(rasterPipeline);
          rp.setBindGroup(0, baseGroup);
          rp.setBindGroup(1, raster[entry.slot]);
          rp.draw(patchCount * (fisheye ? 6 : 3), entry.count * (pyramid ? 4 : fisheye ? 1 : 5));
          rp.end();
          const reduce = encoder.beginComputePass(
            timer ? { timestampWrites: timer.writes(entry.slot, 'compute', false, true) } : {},
          );
          reduce.setPipeline(pipelines.reduce);
          reduce.setBindGroup(0, baseGroup);
          reduce.setBindGroup(1, reducer[entry.slot]);
          reduce.setBindGroup(2, photonGroup);
          reduce.dispatchWorkgroups(1);
          reduce.end();
        };
      }
      const verticesPerReceiver = patchCount * (pyramid ? 12 : fisheye ? 6 : 15);
      const batch = rays
        ? hemisphereRayBatchSize(size, patchCount)
        : mode === 'source'
          ? Math.max(1, Math.min(BATCH, Math.floor(5000000 / Math.max(1, verticesPerReceiver))))
          : BATCH;
      const mapRun = await chunks(
        total,
        batch,
        (e) => params(e.offset, e.count),
        encode,
        (stats) => {
          this.measurement.completedBatches = stats.dispatches;
          this.measurement.dispatches = stats.dispatches;
          this.measurement.submissions = stats.submissions;
          this.measurement.readbacks = stats.readbacks;
        },
      );
      if (!mapRun) return null;
      if (!current() || this.disposed) return null;
      this.view?.destroy();
      this.view = output;
      this.scratch.delete(output);
      this.viewKey = viewKey;
      this.measurement = {
        ...this.measurement,
        phase: 'complete',
        viewBuilds: this.measurement.viewBuilds + 1,
        sourceReused,
        viewReused: false,
        compileMs,
        mapWallMs: performance.now() - mapStarted,
        mapGpuMs: mapRun.gpuMs,
        sourceWallMs,
        submissions: mapRun.submissions,
        dispatches: mapRun.dispatches,
        readbacks: mapRun.readbacks,
        scratchPeakBytes:
          owned.reduce((n, b) => n + b.size, 0) + (rays ? 0 : columns * size * rows * size * 20),
      };
      return { pipeline: pipelines.render, group: this.emptyGroup, primaryMaps: true as const };
    } finally {
      for (const b of owned)
        if (b !== this.view && b !== this.sourceBuffer && b !== this.secondaryBuffer) {
          b.destroy();
          this.scratch.delete(b);
        }
      for (const t of tex) {
        t.destroy();
        this.textures.delete(t);
      }
    }
  }
  viewGroups(resources: TraceResources, stride: number, count: number) {
    if (!this.view) throw Error('No hemisphere view');
    return traceGroups(this.device, this.base, { ...resources, maps: this.view }, stride, count);
  }
  dispose() {
    this.disposed = true;
    this.secondaryBuffer?.destroy();
    this.secondaryBuffer = null;
    this.measurement.phase = 'disposed';
    this.view?.destroy();
    this.view = null;
    this.sourceBuffer?.destroy();
    this.sourceBuffer = null;
    this.emptyPhotons.destroy();
    for (const b of this.scratch) b.destroy();
    this.scratch.clear();
    for (const t of this.textures) t.destroy();
    this.textures.clear();
    this.timer?.dispose();
    this.source = null;
    this.geometry = null;
    this.pipelines.clear();
    this.renders.clear();
    this.rasters.clear();
    this.pyramidReducers.clear();
    this.pyramidReduceGroup = null;
    this.rayPipelines.clear();
    this.rayGroup = null;
  }
}
