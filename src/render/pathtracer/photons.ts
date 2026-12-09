import { RenderError } from '../types.js';
import { type PhotonCache, type PhotonTargets, buildPhotonIndex } from './photon-data.js';
import { photonBakeShader } from './photon-shaders.js';
import { TRACE_SHADER } from './shaders.js';
export interface PhotonJob {
  promise: Promise<PhotonCache>;
  readers: number;
  pending: boolean;
}
export class PhotonMapper {
  private pipeline: Promise<GPUComputePipeline> | undefined;
  private scratch = new Set<GPUBuffer>();
  private disposed = false;
  constructor(
    private device: GPUDevice,
    private depth: number,
    private suppressFresnel = false,
  ) {}
  private buffer(data: ArrayBuffer | ArrayBufferView, usage: number): GPUBuffer {
    if (
      data.byteLength >
      Math.min(
        64 * 1048576,
        this.device.limits.maxStorageBufferBindingSize,
        this.device.limits.maxBufferSize,
      )
    )
      throw new RenderError('RND-E008', 'Photon buffer limit exceeded');
    const buffer = this.device.createBuffer({
      size: Math.max(144, data.byteLength),
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    this.scratch.add(buffer);
    try {
      this.device.queue.writeBuffer(buffer, 0, data as ArrayBuffer);
      return buffer;
    } catch (error) {
      buffer.destroy();
      this.scratch.delete(buffer);
      throw error;
    }
  }
  start(
    targets: PhotonTargets,
    geometry: (ArrayBuffer | ArrayBufferView)[],
    state: Float32Array<ArrayBuffer>,
    radius: number,
    needed: () => boolean,
  ): PhotonJob {
    const job: PhotonJob = { promise: Promise.resolve(null as never), readers: 0, pending: true };
    job.promise = this.build(
      targets,
      geometry,
      state,
      radius,
      () => !this.disposed && (needed() || job.readers > 0),
    ).finally(() => {
      job.pending = false;
    });
    return job;
  }
  private async build(
    targets: PhotonTargets,
    geometry: (ArrayBuffer | ArrayBufferView)[],
    state: Float32Array<ArrayBuffer>,
    radius: number,
    needed: () => boolean,
  ): Promise<PhotonCache> {
    const start = performance.now();
    const launches = targets.data[2] ?? 0;
    const finish = (raw: Float32Array) => {
      const cache = buildPhotonIndex(raw, radius, targets.lookup, this.depth);
      cache.targets = targets.count;
      cache.preparationMs = performance.now() - start;
      return cache;
    };
    if (!targets.count || !state[67]) return finish(new Float32Array(0));
    const owned: GPUBuffer[] = [];
    const own = (data: ArrayBuffer | ArrayBufferView, usage: number) => {
      const b = this.buffer(data, usage);
      owned.push(b);
      return b;
    };
    try {
      // Snapshot into job-owned GPU buffers before yielding; edits may destroy preview resources.
      const buffers = geometry.map((data) => own(data, GPUBufferUsage.STORAGE));
      const base = targets.data[3] ?? 0;
      const input = new Float32Array(base * 4 + launches * 12);
      input.set(targets.data);
      const output = own(input, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
      const uniform = own(state, GPUBufferUsage.UNIFORM);
      if (!this.pipeline) {
        const module = this.device.createShaderModule({ code: photonBakeShader(TRACE_SHADER) });
        this.pipeline = (async () => {
          const info = await module.getCompilationInfo();
          if (info.messages.some((m) => m.type === 'error'))
            throw new RenderError(
              'RND-E002',
              info.messages.map((m) => `${m.lineNum}:${m.linePos} ${m.message}`).join('\n'),
            );
          return this.device.createComputePipelineAsync({
            layout: 'auto',
            compute: {
              module,
              entryPoint: 'bakePhotons',
              constants: { PHOTON_DEPTH: this.depth, SUPPRESS_FRESNEL: +this.suppressFresnel },
            },
          });
        })();
      }
      const pipeline = await this.pipeline;
      if (!needed()) throw new Error('Photon preparation superseded');
      const bindings = [0, 4, 5, 6, 7];
      const entries: GPUBindGroupEntry[] = buffers.map((buffer, i) => ({
        binding: bindings[i] ?? 0,
        resource: { buffer },
      }));
      entries.push(
        { binding: 3, resource: { buffer: uniform } },
        { binding: 10, resource: { buffer: output } },
      );
      const group = this.device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries,
      });
      const integers = new Uint32Array(state.buffer);
      for (let offset = 0; offset < launches; offset += 4096) {
        if (!needed()) throw new Error('Photon preparation superseded');
        integers[27] = offset;
        this.device.queue.writeBuffer(uniform, 0, state);
        const encoder = this.device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(Math.ceil(Math.min(4096, launches - offset) / 64));
        pass.end();
        this.device.queue.submit([encoder.finish()]);
        await this.device.queue.onSubmittedWorkDone();
      }
      if (!needed()) throw new Error('Photon preparation superseded');
      const read = this.device.createBuffer({
        size: launches * 48,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
      });
      owned.push(read);
      this.scratch.add(read);
      const encoder = this.device.createCommandEncoder();
      encoder.copyBufferToBuffer(output, base * 16, read, 0, launches * 48);
      this.device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const raw = new Float32Array(read.getMappedRange()).slice();
      read.unmap();
      return finish(raw);
    } catch (error) {
      if (error instanceof RenderError) throw error;
      throw new RenderError('RND-E008', `Photon preparation failed: ${String(error)}`);
    } finally {
      for (const buffer of owned) {
        buffer.destroy();
        this.scratch.delete(buffer);
      }
    }
  }
  dispose() {
    this.disposed = true;
    for (const buffer of this.scratch) buffer.destroy();
    this.scratch.clear();
  }
}
