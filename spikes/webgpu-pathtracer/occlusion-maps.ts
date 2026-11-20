import { type TraceResources, traceGroups } from './compute-layout.js';
import mapShader from './occlusion-map.wgsl?raw';
import type { GpuTimer } from './timing.js';

const POINTS_PER_DISPATCH = 1024;
type BaseResources = Omit<TraceResources, 'hits' | 'maps'>;

export class OcclusionMaps {
  groups: GPUBindGroup[] = [];
  private hitBuffer: GPUBuffer | null = null;
  private resultBuffer: GPUBuffer | null = null;
  private ranges: GPUBindGroup[] = [];
  private rangeBuffer: GPUBuffer | null = null;
  private width = 0;
  private height = 0;

  private constructor(
    private readonly device: GPUDevice,
    private readonly layout: GPUBindGroupLayout,
    readonly trace: GPUComputePipeline,
    private readonly projection: GPUComputePipeline,
    private readonly combine: GPUComputePipeline,
    private readonly rangeLayout: GPUBindGroupLayout,
  ) {}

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
    const [trace, projection, combine] = await Promise.all([
      device.createComputePipelineAsync({
        layout: baseLayout,
        compute: { module: traceModule, entryPoint: 'main', constants: { DEFER_PRIMARY: 1 } },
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
    return new OcclusionMaps(device, layout, trace, projection, combine, rangeLayout);
  }

  get hits(): GPUBuffer {
    if (!this.hitBuffer) throw new Error('Occlusion maps not allocated');
    return this.hitBuffer;
  }

  bind(base: BaseResources, stride: number, slots: number, width: number, height: number): void {
    if (width !== this.width || height !== this.height) {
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
    this.groups = traceGroups(
      this.device,
      this.layout,
      { ...base, hits: this.hits, maps: this.resultBuffer as GPUBuffer },
      stride,
      slots,
    );
  }

  encode(encoder: GPUCommandEncoder, sample: number, slot: number, timer: GpuTimer | null): void {
    const group = this.groups[slot];
    if (!group) throw new Error('Occlusion-map bindings missing');
    for (let chunk = 0; chunk < this.ranges.length; chunk++) {
      const first = chunk === 0;
      const last = chunk === this.ranges.length - 1;
      const pass = encoder.beginComputePass(
        timer && (first || last)
          ? { timestampWrites: timer.writes(sample, 'map', first, last) }
          : {},
      );
      pass.setPipeline(this.projection);
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, this.ranges[chunk] as GPUBindGroup);
      pass.dispatchWorkgroups(
        Math.min(POINTS_PER_DISPATCH, this.width * this.height - chunk * POINTS_PER_DISPATCH),
      );
      pass.end();
    }
    const pass = encoder.beginComputePass(
      timer ? { timestampWrites: timer.writes(sample, 'combine') } : {},
    );
    pass.setPipeline(this.combine);
    pass.setBindGroup(0, group);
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
    this.hitBuffer = null;
    this.resultBuffer = null;
    this.rangeBuffer = null;
    this.groups = [];
    this.ranges = [];
    this.width = 0;
    this.height = 0;
  }
}
