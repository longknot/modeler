import { emptyDiffusePreparation } from './bvh-diffuse.js';
import type { Bvh } from './bvh.js';
import { type TraceResources, traceGroups } from './compute-layout.js';
import record from './denoise-record.wgsl?raw';
import { denoiseSource } from './denoise-source.js';
import {
  packHemisphereParameters,
  runHemisphereChunks,
  sumHemisphereTimes,
} from './hemisphere-chunks.js';
import { type LoopMode, loopSource } from './loop-source.js';
import { installReplacementPlanes, installSpecularTargets } from './mirror-replacement-data.js';
import {
  buildSpecularNormalMaps,
  setGuidedBalance,
  validateGuidedBudget,
} from './normal-guided-data.js';
import {
  NORMAL_CONFIG_BYTES,
  NORMAL_MAP_LIMIT,
  type NormalLighting,
  type NormalMapData,
  buildNormalMapData,
} from './normal-map-data.js';
import { normalMapSource } from './normal-map-source.js';
import shader from './normal-map.wgsl?raw';
import profileCode from './normal-profile.wgsl?raw';
import { type NormalStorage, packNormalCache } from './normal-storage.js';
import { GpuTimer } from './timing.js';
import trace from './trace.wgsl?raw';

export class NormalMaps {
  readonly layout: GPUBindGroupLayout;
  readonly emptyGroup: GPUBindGroup;
  private empty: GPUBindGroupLayout;
  private source: { packed: Float32Array<ArrayBuffer>; bvh: Bvh } | null = null;
  private geometry: { key: string; value: NormalMapData; buildMs: number } | null = null;
  private committed: {
    key: string;
    buffer: GPUBuffer;
    config: GPUBuffer;
    group: GPUBindGroup;
    bytes: number;
    storage: NormalStorage;
  } | null = null;
  private canonical: {
    key: string;
    dense: Float32Array<ArrayBuffer>;
    config: Uint32Array<ArrayBuffer>;
  } | null = null;
  private modules = new Map<boolean, GPUShaderModule>();
  private pipelines = new Map<string, Promise<GPUComputePipeline>>();
  private timer: GpuTimer | null = null;
  private disposed = false;
  private measurement = {
    ...emptyDiffusePreparation(),
    phase: 'idle',
    clusters: 0,
    mappedTriangles: 0,
    persistentBytes: 0,
    scratchBytes: 0,
    scratchPeakBytes: 0,
    packedPeakBytes: 0,
    sourceDispatches: 0,
    reduceDispatches: 0,
    submissions: 0,
    readbacks: 0,
    lighting: 'baked' as NormalLighting,
    storage: 'dense' as NormalStorage,
    storageReused: false,
    occupiedBins: 0,
    totalBins: 0,
    maxOccupiedBins: 0,
    denseBytes: 0,
    canonicalCpuBytes: 0,
    dataReadbacks: 0,
    representationCpuMs: 0,
    representationWallMs: 0,
    sourceGpuMs: null as number | null,
    reduceGpuMs: null as number | null,
  };
  constructor(
    private device: GPUDevice,
    private base: GPUBindGroupLayout,
    private loops: LoopMode,
    private denoiseLayout: GPUBindGroupLayout,
  ) {
    this.layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        {
          binding: 1,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform', minBindingSize: NORMAL_CONFIG_BYTES },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform', minBindingSize: 48 },
        },
      ],
    });
    this.empty = device.createBindGroupLayout({ entries: [] });
    this.emptyGroup = device.createBindGroup({ layout: this.empty, entries: [] });
  }
  setGeometry(packed: Float32Array<ArrayBuffer>, bvh: Bvh) {
    this.committed?.buffer.destroy();
    this.committed?.config.destroy();
    this.committed = null;
    this.geometry = null;
    this.canonical = null;
    this.source = { packed, bvh };
    this.measurement.persistentBytes = 0;
    this.measurement.phase = 'idle';
    this.measurement.canonicalCpuBytes = 0;
    this.measurement.clusters = 0;
    this.measurement.mappedTriangles = 0;
  }
  stats() {
    return {
      ...this.measurement,
      replacementPlanes: this.geometry
        ? new Float32Array(this.geometry.value.config.buffer)[523]
        : 0,
      canonicalExtraCpuBytes:
        this.canonical?.dense.buffer === this.geometry?.value.data.buffer
          ? 0
          : (this.canonical?.dense.byteLength ?? 0),
      retainedCpuBytes: this.geometry?.value.data.byteLength ?? 0,
    };
  }
  private pipeline(
    kind: 'shade' | 'reduce' | 'trace',
    angle: number,
    deferred = false,
    denoise = false,
    guidedBudget = 0,
    mirrorView = 0,
    mirrorSource = 0,
    replacement = false,
    suppressChains = false,
    connections = false,
    suppressUntargeted = false,
  ) {
    const key = JSON.stringify([
      kind,
      angle,
      deferred,
      denoise,
      guidedBudget,
      mirrorView,
      mirrorSource,
      replacement,
      suppressChains,
      connections,
      suppressUntargeted,
    ]);
    let task = this.pipelines.get(key);
    if (!task) {
      let module = this.modules.get(denoise);
      if (!module) {
        const code = normalMapSource(trace, shader);
        module = this.device.createShaderModule({
          code: loopSource(denoise ? denoiseSource(code, record) : code, this.loops),
        });
        this.modules.set(denoise, module);
      }
      task = this.device.createComputePipelineAsync({
        layout: this.device.createPipelineLayout({
          bindGroupLayouts: [this.base, denoise ? this.denoiseLayout : this.empty, this.layout],
        }),
        compute: {
          module,
          entryPoint:
            kind === 'trace'
              ? 'main'
              : kind === 'shade'
                ? 'shadeNormalSources'
                : 'reduceNormalCells',
          ...(kind === 'trace'
            ? {
                constants: {
                  NORMAL_ANGLE: angle,
                  DEFER_PRIMARY: +deferred,
                  GUIDED_BUDGET: guidedBudget,
                  MIRROR_VIEW: mirrorView,
                  MIRROR_SOURCE: mirrorSource,
                  GUIDED_REPLACE: +replacement,
                  GUIDED_CONNECTIONS: +connections,
                  SUPPRESS_UNTARGETED_MIRRORS: +suppressUntargeted,
                  SUPPRESS_MIRROR_CHAINS: +suppressChains,
                },
              }
            : {}),
        },
      });
      this.pipelines.set(key, task);
    }
    return task;
  }
  async prepare(
    size: number,
    extent: number,
    angle: number,
    samples: number,
    deferred: boolean,
    resources: TraceResources,
    data: Uint8Array,
    profiling: boolean,
    current: () => boolean,
    denoise = false,
    newRun = true,
    storage: NormalStorage = 'rgb8',
    lighting: NormalLighting = 'baked',
    guidedBudget: number | null = null,
    guidedBalance = 0.5,
    mirrorView = 0,
    mirrorSource = 0,
    replacement = false,
    suppressChains = false,
    connections = false,
    suppressUntargeted = false,
  ) {
    if (guidedBudget !== null) validateGuidedBudget(guidedBudget);
    const material = lighting === 'material' || guidedBudget !== null;
    const active = () => current() && !this.disposed;
    if (!active()) return null;
    const geometryKey = JSON.stringify([
      size,
      extent,
      guidedBudget !== null
        ? connections
          ? 'connections'
          : replacement
            ? 'replacement'
            : 'guided'
        : lighting,
    ]);
    if (this.geometry?.key !== geometryKey) {
      if (!this.source) throw Error('Missing normal-map geometry');
      const start = performance.now();
      const budget = NORMAL_MAP_LIMIT - (this.committed?.bytes ?? 0);
      const value =
        guidedBudget !== null
          ? buildSpecularNormalMaps(this.source.packed, this.source.bvh, size, extent, budget)
          : buildNormalMapData(this.source.packed, this.source.bvh, size, extent, budget, material);
      if (replacement && this.source)
        (connections ? installSpecularTargets : installReplacementPlanes)(
          this.source.packed,
          value.config,
        );
      this.geometry = { key: geometryKey, value, buildMs: performance.now() - start };
    }
    const geometry = this.geometry;
    const copy = data.slice();
    const ints = new Uint32Array(copy.buffer);
    const floats = new Float32Array(copy.buffer);
    ints[27] = 0; // image sample
    ints[31] = (ints[31] ?? 0) & 3; // retain traversal/shadow flags, remove camera/grid bits
    const key = material
      ? geometryKey
      : JSON.stringify([
          geometryKey,
          Array.from(floats.slice(16, 24)),
          ints[29],
          ints[30],
          ints[31],
          samples,
        ]);
    const compile = performance.now();
    const pipeline = await this.pipeline(
      'trace',
      angle,
      deferred,
      denoise,
      guidedBudget ?? 0,
      mirrorView,
      mirrorView === 0 ? 0 : mirrorSource,
      replacement,
      suppressChains,
      connections,
      suppressUntargeted,
    );
    if (!active()) return null;
    if (guidedBudget !== null) {
      setGuidedBalance(geometry.value.config, guidedBalance);
      if (this.committed?.key === key)
        this.device.queue.writeBuffer(
          this.committed.config,
          40,
          geometry.value.config.slice(10, 11),
        );
    }
    const preparation = {
      ...emptyDiffusePreparation(),
      buildMs: geometry.buildMs,
      compileMs: performance.now() - compile,
    };
    if (this.committed?.key === key && this.committed.storage === storage) {
      preparation.reused = true;
      if (newRun) {
        this.measurement.reused = true;
        this.measurement.storageReused = true;
      }
      return { pipeline, group: this.committed.group, preparation };
    }
    if (this.canonical?.key === key) {
      preparation.reused = true;
      this.measurement.packedPeakBytes = 0;
      return this.install(storage, pipeline, preparation, this.canonical, active, 0);
    }
    const g = geometry.value;
    if (material) {
      const started = performance.now();
      this.measurement = {
        ...this.measurement,
        reused: false,
        lighting,
        sourceDispatches: 0,
        reduceDispatches: 0,
        submissions: 0,
        readbacks: 0,
        sourceGpuMs: null,
        reduceGpuMs: null,
        scratchPeakBytes: 0,
        packedPeakBytes: 0,
        clusters: g.clusters,
        mappedTriangles: g.mappedTriangles,
      };
      const result = await this.install(
        storage,
        pipeline,
        preparation,
        { key, dense: g.data, config: g.config },
        active,
        0,
      );
      if (result) {
        preparation.wallMs = performance.now() - started;
        this.measurement.wallMs = preparation.wallMs;
      }
      return result;
    }
    const limit = Math.min(
      this.device.limits.maxBufferSize,
      this.device.limits.maxStorageBufferBindingSize,
    );
    // Readback is one dense prefix; worst sparse-float payload is below 1.3 dense prefixes.
    if (
      g.data.byteLength > limit ||
      g.persistentBytes > limit ||
      g.data.byteLength + Math.ceil(g.persistentBytes * 2.3) + (this.committed?.bytes ?? 0) >
        NORMAL_MAP_LIMIT
    )
      throw Error('Normal map packed memory budget exceeds device limits');
    const shade = await this.pipeline('shade', angle);
    const reduce = await this.pipeline('reduce', angle);
    if (!active()) return null;
    preparation.compileMs = performance.now() - compile;
    const started = performance.now();
    const scratch: GPUBuffer[] = [];
    let config: GPUBuffer | null = null;
    let dispatch: GPUBuffer | null = null;
    this.measurement = {
      ...this.measurement,
      reused: false,
      phase: 'source',
      sourceDispatches: 0,
      reduceDispatches: 0,
      submissions: 0,
      readbacks: 0,
      sourceGpuMs: null,
      reduceGpuMs: null,
      scratchBytes: 0,
      scratchPeakBytes: 0,
      packedPeakBytes: g.data.byteLength + g.persistentBytes + (this.committed?.bytes ?? 0),
      clusters: g.clusters,
      mappedTriangles: g.mappedTriangles,
      buildMs: geometry.buildMs,
    };
    const allocate = (bytes: number, usage: GPUBufferUsageFlags) => {
      const buffer = this.device.createBuffer({ size: bytes, usage });
      scratch.push(buffer);
      this.measurement.scratchBytes += bytes;
      this.measurement.scratchPeakBytes = Math.max(
        this.measurement.scratchPeakBytes,
        this.measurement.scratchBytes,
      );
      return buffer;
    };
    try {
      const full = allocate(
        g.data.byteLength,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
      );
      config = allocate(NORMAL_CONFIG_BYTES, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
      const stride =
        Math.ceil(48 / this.device.limits.minUniformBufferOffsetAlignment) *
        this.device.limits.minUniformBufferOffsetAlignment;
      // Eight aligned transient slots serve serial command chunks.
      dispatch = allocate(stride * 8, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
      const uniform = allocate(128, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
      this.device.queue.writeBuffer(full, 0, g.data);
      const values = g.config.slice();
      values[10] = samples;
      this.device.queue.writeBuffer(config, 0, values);
      this.device.queue.writeBuffer(uniform, 0, copy);
      const sourceGroup = traceGroups(
        this.device,
        this.base,
        { ...resources, uniform },
        128,
        1,
      )[0] as GPUBindGroup;
      const groups = Array.from({ length: 8 }, (_, slot) =>
        this.device.createBindGroup({
          layout: this.layout,
          entries: [
            { binding: 0, resource: { buffer: full } },
            { binding: 1, resource: { buffer: config as GPUBuffer } },
            {
              binding: 2,
              resource: { buffer: dispatch as GPUBuffer, offset: slot * stride, size: 48 },
            },
          ],
        }),
      );
      if (profiling) this.timer ??= new GpuTimer(this.device);
      const timer = profiling ? this.timer : null;
      const phase = async (
        total: number,
        step: number,
        compute: GPUComputePipeline,
        name: 'source' | 'reduce',
      ) => {
        this.measurement.phase = name;
        const result = await runHemisphereChunks({
          total,
          step,
          batched: true,
          current: active,
          yield: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
          progress: (stats) => {
            this.measurement[name === 'source' ? 'sourceDispatches' : 'reduceDispatches'] =
              stats.dispatches;
          },
          submit: async (entries) => {
            const began = performance.now();
            this.device.queue.writeBuffer(
              dispatch as GPUBuffer,
              0,
              packHemisphereParameters(
                entries,
                stride,
                (e) => new Uint32Array([e.offset, e.count, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
              ),
            );
            const encoder = this.device.createCommandEncoder();
            for (const entry of entries) {
              const pass = encoder.beginComputePass(
                timer ? { timestampWrites: timer.writes(entry.slot, 'compute') } : {},
              );
              pass.setPipeline(compute);
              pass.setBindGroup(0, sourceGroup);
              pass.setBindGroup(1, this.emptyGroup);
              pass.setBindGroup(2, groups[entry.slot] as GPUBindGroup);
              pass.dispatchWorkgroups(Math.ceil(entry.count / 64));
              pass.end();
            }
            const bytes = timer?.resolveBatch(encoder, entries.length - 1, entries.length) ?? 0;
            this.device.queue.submit([encoder.finish()]);
            await this.device.queue.onSubmittedWorkDone();
            if (!active()) return null;
            const gpuMs =
              timer && bytes ? sumHemisphereTimes(await timer.read(bytes), entries.length) : null;
            this.measurement.submissions++;
            this.measurement.readbacks += bytes ? 1 : 0;
            return { gpuMs, readbacks: bytes ? 1 : 0, elapsedMs: performance.now() - began };
          },
        });
        return result;
      };
      const source = await phase(g.entries, 64, shade, 'source');
      if (!source || !active()) return null;
      this.measurement.sourceGpuMs = source.gpuMs;
      const reduced = await phase(g.clusters * g.binCount, 4096, reduce, 'reduce');
      if (!reduced || !active()) return null;
      this.measurement.reduceGpuMs = reduced.gpuMs;
      const readback = allocate(
        g.persistentBytes,
        GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      );
      const encoder = this.device.createCommandEncoder();
      encoder.copyBufferToBuffer(full, 0, readback, 0, g.persistentBytes);
      this.device.queue.submit([encoder.finish()]);
      this.measurement.submissions++;
      await readback.mapAsync(GPUMapMode.READ);
      if (!active()) return null;
      const dense = new Float32Array(readback.getMappedRange().slice(0));
      readback.unmap();
      this.measurement.dataReadbacks++;
      preparation.gpuMs =
        source.gpuMs !== null && reduced.gpuMs !== null ? source.gpuMs + reduced.gpuMs : null;
      const result = await this.install(
        storage,
        pipeline,
        preparation,
        { key, dense, config: values },
        active,
        g.data.byteLength + g.persistentBytes,
      );
      if (result) {
        preparation.wallMs = performance.now() - started;
        this.measurement.wallMs = preparation.wallMs;
      }
      return result;
    } finally {
      for (const buffer of scratch) buffer.destroy();
      this.measurement.scratchBytes = 0;
      if (this.measurement.phase !== 'ready')
        this.measurement.phase = this.committed ? 'ready' : 'idle';
    }
  }
  private async install(
    storage: NormalStorage,
    pipeline: GPUComputePipeline,
    preparation: ReturnType<typeof emptyDiffusePreparation>,
    canonical: { key: string; dense: Float32Array<ArrayBuffer>; config: Uint32Array<ArrayBuffer> },
    active: () => boolean,
    stagedBytes: number,
  ) {
    this.measurement.phase = 'pack';
    const began = performance.now();
    const owned: GPUBuffer[] = [];
    let allocated = 0;
    const allocate = (size: number, usage: GPUBufferUsageFlags) => {
      const buffer = this.device.createBuffer({ size, usage });
      owned.push(buffer);
      allocated += size;
      this.measurement.scratchBytes += size;
      this.measurement.scratchPeakBytes = Math.max(
        this.measurement.scratchPeakBytes,
        this.measurement.scratchBytes,
      );
      return buffer;
    };
    try {
      const encoded = packNormalCache(
        canonical.dense,
        canonical.config,
        storage,
        Math.min(this.device.limits.maxBufferSize, this.device.limits.maxStorageBufferBindingSize),
      );
      const cpuMs = performance.now() - began;
      if (!active()) return null;
      const peak = stagedBytes + encoded.data.byteLength + (this.committed?.bytes ?? 0);
      if (peak > NORMAL_MAP_LIMIT) throw Error('Normal representation peak memory budget exceeded');
      this.measurement.packedPeakBytes = Math.max(this.measurement.packedPeakBytes, peak);
      const buffer = allocate(
        encoded.data.byteLength,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      );
      const config = allocate(
        NORMAL_CONFIG_BYTES,
        GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      );
      this.device.queue.writeBuffer(buffer, 0, encoded.data);
      this.device.queue.writeBuffer(config, 0, encoded.config);
      await this.device.queue.onSubmittedWorkDone();
      if (!active()) return null;
      const group = this.device.createBindGroup({
        layout: this.layout,
        entries: [
          { binding: 0, resource: { buffer } },
          { binding: 1, resource: { buffer: config } },
          { binding: 2, resource: { buffer: config, size: 48 } },
        ],
      });
      this.committed?.buffer.destroy();
      this.committed?.config.destroy();
      this.committed = {
        key: canonical.key,
        buffer,
        config,
        group,
        bytes: encoded.data.byteLength,
        storage,
      };
      this.canonical = canonical;
      owned.length = 0;
      this.measurement = {
        ...this.measurement,
        ...preparation,
        phase: 'ready',
        storage,
        lighting: (canonical.config[11] ?? 0) & 256 ? 'material' : 'baked',
        storageReused: false,
        occupiedBins: encoded.occupiedBins,
        totalBins: encoded.totalBins,
        maxOccupiedBins: encoded.maxOccupiedBins,
        denseBytes: canonical.dense.byteLength,
        canonicalCpuBytes: canonical.dense.byteLength,
        representationCpuMs: cpuMs,
        representationWallMs: performance.now() - began,
        persistentBytes: encoded.data.byteLength + NORMAL_CONFIG_BYTES,
      };
      return { pipeline, group, preparation };
    } finally {
      for (const buffer of owned) buffer.destroy();
      this.measurement.scratchBytes -= allocated;
      if (this.measurement.phase === 'pack')
        this.measurement.phase = this.committed ? 'ready' : 'idle';
    }
  }
  private profileTask: Promise<GPUComputePipeline> | null = null;
  private profileLayout: GPUBindGroupLayout | null = null;
  async profile(pattern: 'coherent' | 'random', queries = 65536) {
    if (
      !['coherent', 'random'].includes(pattern) ||
      !Number.isInteger(queries) ||
      queries < 1 ||
      queries > 262144
    )
      throw Error('Invalid normal lookup benchmark settings');
    if (!this.committed || !this.geometry?.value.clusters || this.disposed)
      throw Error('Prepare a nonempty normal cache first');
    if (!this.device.features.has('timestamp-query'))
      throw Error('Normal lookup benchmark requires timestamps');
    if (!this.profileTask) {
      this.profileLayout = this.device.createBindGroupLayout({
        entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
      });
      const module = this.device.createShaderModule({
        code: loopSource(normalMapSource(trace, shader) + profileCode, this.loops),
      });
      this.profileTask = this.device.createComputePipelineAsync({
        layout: this.device.createPipelineLayout({
          bindGroupLayouts: [this.empty, this.profileLayout, this.layout],
        }),
        compute: { module, entryPoint: 'profileNormalLookups' },
      });
    }
    const pipeline = await this.profileTask;
    const cache = this.committed;
    if (!cache || this.disposed) throw Error('Normal cache changed');
    const owned: GPUBuffer[] = [];
    const timer = new GpuTimer(this.device);
    const allocate = (size: number, usage: GPUBufferUsageFlags) => {
      const b = this.device.createBuffer({ size, usage });
      owned.push(b);
      return b;
    };
    try {
      const output = allocate(queries * 16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
      const params = allocate(48, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
      const read = allocate(16, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST);
      this.device.queue.writeBuffer(
        params,
        0,
        new Uint32Array([queries, 0, +(pattern === 'coherent'), 12345, 0, 0, 0, 0, 0, 0, 0, 0]),
      );
      const outGroup = this.device.createBindGroup({
        layout: this.profileLayout as GPUBindGroupLayout,
        entries: [{ binding: 0, resource: { buffer: output } }],
      });
      const group = this.device.createBindGroup({
        layout: this.layout,
        entries: [
          { binding: 0, resource: { buffer: cache.buffer } },
          { binding: 1, resource: { buffer: cache.config } },
          { binding: 2, resource: { buffer: params } },
        ],
      });
      const encoder = this.device.createCommandEncoder();
      const pass = encoder.beginComputePass({ timestampWrites: timer.writes(0, 'compute') });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, this.emptyGroup);
      pass.setBindGroup(1, outGroup);
      pass.setBindGroup(2, group);
      pass.dispatchWorkgroups(Math.ceil(queries / 64));
      pass.end();
      const bytes = timer.resolveBatch(encoder, 0, 1);
      encoder.copyBufferToBuffer(output, 0, read, 0, 16);
      this.device.queue.submit([encoder.finish()]);
      await this.device.queue.onSubmittedWorkDone();
      const gpuMs = sumHemisphereTimes(await timer.read(bytes), 1);
      await read.mapAsync(GPUMapMode.READ);
      const checksum = Array.from(new Float32Array(read.getMappedRange().slice(0)));
      read.unmap();
      return { pattern, storage: cache.storage, queries: queries * 8, gpuMs, checksum };
    } finally {
      for (const b of owned) b.destroy();
      timer.dispose();
    }
  }
  dispose() {
    this.disposed = true;
    this.committed?.buffer.destroy();
    this.committed?.config.destroy();
    this.committed = null;
    this.geometry = null;
    this.canonical = null;
    this.source = null;
    this.measurement.canonicalCpuBytes = 0;
    this.timer?.dispose();
    this.profileTask = null;
    this.pipelines.clear();
    this.modules.clear();
    this.measurement.persistentBytes = 0;
  }
}
