// Spike-only profiling. GPU timestamps are nanoseconds, with browser-reduced precision.
export const TIMING_BATCH_SIZE = 32;
const QUERY_COUNT = TIMING_BATCH_SIZE * 4;
const BUFFER_BYTES = QUERY_COUNT * 8;

export function summarize(values: readonly number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const totalMs = values.reduce((sum, value) => sum + value, 0);
  return {
    totalMs,
    meanMs: totalMs / values.length,
    minMs: sorted[0] as number,
    maxMs: sorted[sorted.length - 1] as number,
    p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1] as number,
  };
}

export class TimingRun {
  readonly cpuEncode: number[] = [];
  readonly queueWait: number[] = [];
  readonly schedulerYield: number[] = [];
  readonly readback: number[] = [];
  private readonly compute: number[] = [];
  private readonly presentation: number[] = [];
  private readonly span: number[] = [];
  private invalid = 0;

  addGpu(timestamps: BigUint64Array): void {
    for (let i = 0; i + 3 < timestamps.length; i += 4) {
      const a = timestamps[i] as bigint;
      const b = timestamps[i + 1] as bigint;
      const c = timestamps[i + 2] as bigint;
      const d = timestamps[i + 3] as bigint;
      if (a > b || b > c || c > d) {
        this.invalid++;
        continue;
      }
      this.compute.push(Number(b - a) / 1e6);
      this.presentation.push(Number(d - c) / 1e6);
      this.span.push(Number(d - a) / 1e6);
    }
  }

  snapshot(supported: boolean, enabled: boolean) {
    return {
      supported,
      enabled,
      batchSize: TIMING_BATCH_SIZE,
      measuredSamples: this.compute.length,
      invalidSamples: this.invalid,
      cpuSamples: this.cpuEncode.length,
      readbackBatches: this.readback.length,
      compute: summarize(this.compute),
      presentation: summarize(this.presentation),
      gpuSpan: summarize(this.span),
      cpuEncode: summarize(this.cpuEncode),
      queueWait: summarize(this.queueWait),
      schedulerYield: summarize(this.schedulerYield),
      readback: summarize(this.readback),
    };
  }
}

// One query set and two fixed-size buffers, reused only by the serial sample pump.
// Mapping happens once per batch after the existing queue completion wait.
export class GpuTimer {
  private readonly queries: GPUQuerySet;
  private readonly resolve: GPUBuffer;
  private readonly readback: GPUBuffer;

  constructor(device: GPUDevice) {
    this.queries = device.createQuerySet({ type: 'timestamp', count: QUERY_COUNT });
    this.resolve = device.createBuffer({
      size: BUFFER_BYTES,
      usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
    });
    this.readback = device.createBuffer({
      size: BUFFER_BYTES,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
  }

  writes(sample: number, pass: 'compute' | 'presentation'): GPUComputePassTimestampWrites {
    const index = (sample % TIMING_BATCH_SIZE) * 4 + (pass === 'compute' ? 0 : 2);
    return {
      querySet: this.queries,
      beginningOfPassWriteIndex: index,
      endOfPassWriteIndex: index + 1,
    };
  }

  resolveBatch(encoder: GPUCommandEncoder, sample: number, target: number): number {
    const count = (sample % TIMING_BATCH_SIZE) + 1;
    if (count !== TIMING_BATCH_SIZE && sample + 1 !== target) return 0;
    const bytes = count * 4 * 8;
    encoder.resolveQuerySet(this.queries, 0, count * 4, this.resolve, 0);
    encoder.copyBufferToBuffer(this.resolve, 0, this.readback, 0, bytes);
    return bytes;
  }

  async read(bytes: number): Promise<BigUint64Array> {
    try {
      await this.readback.mapAsync(GPUMapMode.READ, 0, bytes);
      return new BigUint64Array(this.readback.getMappedRange(0, bytes).slice(0));
    } finally {
      if (this.readback.mapState === 'mapped') this.readback.unmap();
    }
  }

  dispose(): void {
    this.queries.destroy();
    this.resolve.destroy();
    this.readback.destroy();
  }
}
