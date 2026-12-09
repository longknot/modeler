import { type TraceResources, traceGroups } from './compute-layout.js';
import record from './denoise-record.wgsl?raw';
import { denoiseSource } from './denoise-source.js';
import prefix from './first-diffuse.wgsl?raw';
import { type LoopMode, loopSource } from './loop-source.js';
import { buildDepthPhotonCache } from './mesh-photon-data.js';
import {
  MESH_PHOTON_CHUNK,
  type MeshPhotonTargets,
  buildMeshPhotonTargets,
} from './mesh-photon-targets.js';
import bake from './photon-bake.wgsl?raw';
import cache from './photon-cache.wgsl?raw';
import {
  type CausticMode,
  PHOTON_CHUNK,
  type PhotonGather,
  buildPhotonCache,
  indexPhotonCells,
  meshPhotons,
  photonEstimate,
  photonTargets,
  unifiedPhotons,
} from './photon-data.js';
import { PhotonGatherCache } from './photon-gather.js';
import { photonSource } from './photon-source.js';
import { GpuTimer } from './timing.js';
import trace from './trace.wgsl?raw';

export class PhotonCaustics {
  private packed: Float32Array<ArrayBuffer> | null = null;
  private buffer: GPUBuffer | null = null;
  private group: GPUBindGroup | null = null;
  private key = '';
  private version = 0;
  private meshTargets: { key: string; table: MeshPhotonTargets } | null = null;
  private readonly gathered: PhotonGatherCache;
  private profileData: Uint8Array | null = null;
  private disposed = false;
  private pipelines = new Map<string, Promise<GPUComputePipeline>>();
  private bakePipelines = new Map<boolean, Promise<GPUComputePipeline>>();
  private timer: GpuTimer | null = null;
  private scratch = new Set<GPUBuffer>();
  private measurement = {
    builds: 0,
    emitted: 0,
    deposits: 0,
    targets: 0,
    sphereTargets: 0,
    planarTargets: 0,
    targetBytes: 0,
    targetBuildMs: 0,
    targetReused: false,
    depthDeposits: [0, 0, 0, 0],
    cacheBytes: 0,
    scratchPeakBytes: 0,
    wallMs: 0,
    bakeGpuMs: null as number | null,
    readbackMs: 0,
    indexMs: 0,
    compileMs: 0,
    reused: false,
  };
  readonly emptyGroup: GPUBindGroup;
  private readonly empty: GPUBindGroupLayout;
  private readonly readLayout: GPUBindGroupLayout;
  private readonly writeLayout: GPUBindGroupLayout;
  constructor(
    private readonly device: GPUDevice,
    private readonly base: GPUBindGroupLayout,
    private readonly denoiseLayout: GPUBindGroupLayout,
    private readonly loops: LoopMode,
  ) {
    this.empty = device.createBindGroupLayout({ entries: [] });
    this.emptyGroup = device.createBindGroup({ layout: this.empty, entries: [] });
    this.readLayout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      ],
    });
    this.writeLayout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
    this.gathered = new PhotonGatherCache(
      device,
      base,
      this.empty,
      this.emptyGroup,
      this.readLayout,
      loops,
    );
  }
  setGeometry(packed: Float32Array<ArrayBuffer>) {
    this.packed = packed;
    this.key = '';
    this.meshTargets = null;
  }
  worldState() {
    if (!this.buffer) throw Error('No photon world cache');
    return { buffer: this.buffer, version: this.version };
  }
  stats() {
    return {
      ...this.measurement,
      gathered: this.gathered.stats(),
      scratchBytes: Array.from(this.scratch).reduce((sum, b) => sum + b.size, 0),
    };
  }
  private pipeline(mode: CausticMode, oneBounce: boolean, denoise: boolean, gather: PhotonGather) {
    const key = JSON.stringify([mode, oneBounce, denoise, gather]);
    let task = this.pipelines.get(key);
    if (!task) {
      const transport = photonSource(trace, oneBounce);
      const source = `${denoise ? denoiseSource(transport, record) : transport}\n${prefix}\n${cache}`;
      const module = this.device.createShaderModule({
        code: loopSource(source, this.loops),
      });
      task = this.device.createComputePipelineAsync({
        layout: this.device.createPipelineLayout({
          bindGroupLayouts: [this.base, denoise ? this.denoiseLayout : this.empty, this.readLayout],
        }),
        compute: {
          module,
          entryPoint: 'main',
          constants: {
            USE_PHOTONS: Number(photonEstimate(mode)),
            UNIFIED_MIRRORS: Number(unifiedPhotons(mode)),
            MESH_PHOTONS: Number(meshPhotons(mode)),
            INDEXED_GATHER: Number(gather !== 'reference'),
            CACHE_PRIMARY_GATHER: Number(gather === 'cached'),
            FIXED_PHOTON_CAMERA: Number(
              gather === 'cached' || gather === 'fixed' || unifiedPhotons(mode),
            ),
            CAUSTICS_ONLY: Number(mode.endsWith('only')),
          },
        },
      });
      this.pipelines.set(key, task);
    }
    return task;
  }
  private allocation(size: number, usage: GPUBufferUsageFlags) {
    if (
      size >
      Math.min(this.device.limits.maxBufferSize, this.device.limits.maxStorageBufferBindingSize)
    )
      throw Error('Photon buffer exceeds device limits');
    return this.device.createBuffer({ size, usage });
  }
  async prepare(
    mode: CausticMode,
    budget: number,
    radius: number,
    oneBounce: boolean,
    denoise: boolean,
    resources: TraceResources,
    data: Uint8Array,
    profiling: boolean,
    current: () => boolean,
    first = true,
    gather: PhotonGather = 'reference',
  ) {
    const mesh = meshPhotons(mode);
    this.gathered.setMesh(mesh);
    const compileStart = performance.now();
    const pipeline = await this.pipeline(mode, oneBounce, denoise, gather);
    if (!current() || this.disposed) return null;
    const photons = photonEstimate(mode);
    this.profileData = data.slice();
    const ready = async (group: GPUBindGroup) => {
      if (gather === 'cached' && photons) {
        const maps = await this.gathered.prepare(
          this.version,
          resources,
          group,
          data,
          profiling,
          current,
          first,
        );
        if (!maps) return null;
        return { pipeline, group, primaryMaps: true as const };
      }
      return { pipeline, group, primaryMaps: false as const };
    };
    const floats = new Float32Array(data.slice().buffer);
    const ints = new Uint32Array(floats.buffer);
    const key = photons
      ? JSON.stringify([
          Array.from(floats.slice(16, 24)),
          ints[30],
          ints[29],
          budget,
          radius,
          gather === 'reference',
          unifiedPhotons(mode),
          mesh,
        ])
      : 'reference';
    let compileMs = performance.now() - compileStart;
    if (!photons && this.group) {
      if (first) this.measurement.reused = true;
      return await ready(this.group);
    }
    if (this.key === key && this.group) {
      if (first) this.measurement.reused = true;
      return await ready(this.group);
    }
    this.key = '';
    const started = performance.now();
    const targetStart = performance.now();
    let targetReused = false;
    let targets: MeshPhotonTargets = {
      data: new Float32Array(),
      count: 0,
      sphereTargets: 0,
      planarTargets: 0,
    };
    if (photons) {
      if (mesh) {
        const targetKey = JSON.stringify(Array.from(floats.slice(16, 20)));
        if (this.meshTargets?.key === targetKey) {
          targets = this.meshTargets.table;
          targetReused = true;
        } else {
          const table = await buildMeshPhotonTargets(
            this.packed ?? new Float32Array(),
            Array.from(floats.slice(16, 19)),
            floats[19] ?? 0,
            () => current() && !this.disposed,
          );
          if (!table || !current() || this.disposed) return null;
          targets = table;
          this.meshTargets = { key: targetKey, table };
        }
      } else {
        const list = photonTargets(
          this.packed ?? new Float32Array(),
          Array.from(floats.slice(16, 19)),
          floats[19] ?? 0,
          unifiedPhotons(mode),
        );
        const data = new Float32Array(list.length * 4);
        list.forEach((t, i) => data.set([t.index, t.probability, t.cdf, 0], i * 4));
        targets = {
          data,
          count: list.length,
          sphereTargets: list.filter((t) => this.packed?.[t.index * 36 + 7] === 3).length,
          planarTargets: list.filter((t) => this.packed?.[t.index * 36 + 7] === 1).length,
        };
      }
    }
    if (!current() || this.disposed) return null;
    const targetBuildMs = performance.now() - targetStart;
    if (photons && !targets.count) throw Error('Photon caustics require supported mirror targets');
    let result = buildPhotonCache(new Float32Array(), radius, budget);
    let bakeGpuMs: number | null = null;
    let readbackMs = 0;
    let indexMs = 0;
    let scratchPeakBytes = 0;
    let depthDeposits = [0, 0, 0, 0];
    if (photons) {
      const bakeStart = performance.now();
      let bakeTask = this.bakePipelines.get(mesh);
      if (!bakeTask) {
        bakeTask = this.device.createComputePipelineAsync({
          layout: this.device.createPipelineLayout({
            bindGroupLayouts: [this.base, this.empty, this.writeLayout],
          }),
          compute: {
            module: this.device.createShaderModule({
              code: loopSource(`${trace}\n${bake}`, this.loops),
            }),
            entryPoint: 'bakePhotons',
            constants: { MESH_PHOTONS: Number(mesh) },
          },
        });
        this.bakePipelines.set(mesh, bakeTask);
      }
      const baking = await bakeTask;
      compileMs += performance.now() - bakeStart;
      if (!current() || this.disposed) return null;
      const chunkSize = mesh ? MESH_PHOTON_CHUNK : PHOTON_CHUNK;
      const slotOffset = (1 + targets.count) * 16;
      const size = slotOffset + chunkSize * 48;
      const output = this.allocation(
        size,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
      );
      const readback = this.device.createBuffer({
        size: chunkSize * 48,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });
      const uniform = this.device.createBuffer({
        size: 128,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      for (const b of [output, readback, uniform]) this.scratch.add(b);
      scratchPeakBytes = size + readback.size + 128;
      try {
        this.device.queue.writeBuffer(output, 16, targets.data);
        ints[27] = 0;
        ints[31] = (ints[31] ?? 0) & 3;
        this.device.queue.writeBuffer(uniform, 0, ints);
        const group = traceGroups(
          this.device,
          this.base,
          { ...resources, uniform },
          128,
          1,
        )[0] as GPUBindGroup;
        const writing = this.device.createBindGroup({
          layout: this.writeLayout,
          entries: [{ binding: 0, resource: { buffer: output } }],
        });
        const records = new Float32Array(budget * 12);
        if (profiling && this.device.features.has('timestamp-query'))
          this.timer ??= new GpuTimer(this.device);
        const timer = profiling ? this.timer : null;
        if (timer) bakeGpuMs = 0;
        for (let start = 0; start < budget; start += chunkSize) {
          if (!current() || this.disposed) return null;
          const count = Math.min(chunkSize, budget - start);
          this.device.queue.writeBuffer(
            output,
            0,
            new Float32Array([budget, targets.count, start, count]),
          );
          const encoder = this.device.createCommandEncoder();
          const pass = encoder.beginComputePass(
            timer ? { timestampWrites: timer.writes(0, 'compute') } : {},
          );
          pass.setPipeline(baking);
          pass.setBindGroup(0, group);
          pass.setBindGroup(1, this.emptyGroup);
          pass.setBindGroup(2, writing);
          pass.dispatchWorkgroups(Math.ceil(count / 64));
          pass.end();
          encoder.copyBufferToBuffer(output, slotOffset, readback, 0, count * 48);
          const bytes = timer?.resolveBatch(encoder, 0, 1) ?? 0;
          const wait = performance.now();
          this.device.queue.submit([encoder.finish()]);
          await readback.mapAsync(GPUMapMode.READ);
          if (!current() || this.disposed) {
            readback.unmap();
            return null;
          }
          records.set(
            new Float32Array(readback.getMappedRange()).subarray(0, count * 12),
            start * 12,
          );
          readback.unmap();
          readbackMs += performance.now() - wait;
          if (timer && bytes) {
            const times = await timer.read(bytes);
            if (!current() || this.disposed) return null;
            bakeGpuMs = (bakeGpuMs ?? 0) + Number((times[1] ?? 0n) - (times[0] ?? 0n)) / 1e6;
          }
        }
        const indexing = performance.now();
        if (mesh) {
          const banks = buildDepthPhotonCache(records, radius, budget, gather !== 'reference');
          result = banks;
          depthDeposits = banks.depthCounts;
        } else {
          result = buildPhotonCache(records, radius, budget);
          if (gather !== 'reference') result = { ...result, data: indexPhotonCells(result.data) };
          depthDeposits = [result.count, 0, 0, 0];
        }
        indexMs = performance.now() - indexing;
      } finally {
        for (const b of [output, readback, uniform]) {
          b.destroy();
          this.scratch.delete(b);
        }
      }
    }
    if (!current() || this.disposed) return null;
    const buffer = this.allocation(
      result.data.byteLength,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    );
    this.device.queue.writeBuffer(buffer, 0, result.data);
    const group = this.device.createBindGroup({
      layout: this.readLayout,
      entries: [{ binding: 0, resource: { buffer } }],
    });
    this.buffer?.destroy();
    this.buffer = buffer;
    this.group = group;
    this.key = key;
    this.version++;
    this.measurement = {
      ...this.measurement,
      builds: this.measurement.builds + Number(photons),
      emitted: photons ? budget : 0,
      deposits: result.count,
      targets: targets.count,
      sphereTargets: targets.sphereTargets,
      planarTargets: targets.planarTargets,
      targetBytes: targets.data.byteLength,
      targetBuildMs,
      targetReused,
      depthDeposits,
      cacheBytes: buffer.size,
      scratchPeakBytes,
      wallMs: performance.now() - started,
      compileMs,
      bakeGpuMs,
      readbackMs,
      indexMs,
      reused: false,
    };
    return await ready(group);
  }
  viewGroups(resources: TraceResources, stride: number, count: number) {
    return this.gathered.traceGroups(resources, stride, count);
  }
  async profileGather(resources: TraceResources, indexed: boolean, current: () => boolean) {
    if (!this.group || !this.profileData || !this.key)
      throw Error('Complete photon rendering first');
    return await this.gathered.profile(resources, this.group, this.profileData, indexed, current);
  }
  async readGathered() {
    return await this.gathered.read();
  }
  async readCache(): Promise<Float32Array<ArrayBuffer>> {
    if (!this.buffer) throw Error('No completed photon cache');
    const read = this.device.createBuffer({
      size: this.buffer.size,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const encoder = this.device.createCommandEncoder();
      encoder.copyBufferToBuffer(this.buffer, 0, read, 0, read.size);
      this.device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      return new Float32Array(read.getMappedRange()).slice();
    } finally {
      read.destroy();
    }
  }
  dispose() {
    this.disposed = true;
    this.gathered.dispose();
    this.packed = null;
    this.meshTargets = null;
    this.buffer?.destroy();
    for (const b of this.scratch) b.destroy();
    this.scratch.clear();
    this.timer?.dispose();
    this.pipelines.clear();
    this.bakePipelines.clear();
  }
}
