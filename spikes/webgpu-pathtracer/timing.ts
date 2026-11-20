// Spike-only profiling. GPU timestamps are nanoseconds, with browser-reduced precision.
export const TIMING_BATCH_SIZE = 32;
const QUERY_COUNT = TIMING_BATCH_SIZE * 8;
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
  readonly sampleCounts: number[] = [];
  latestSampleMs: number | null = null;
  private readonly batches: {
    first: number;
    count: number;
    present: boolean;
    map: boolean;
    projection: boolean;
  }[] = [];
  private readonly compute: number[] = [];
  private readonly presentation: number[] = [];
  private readonly span: number[] = [];
  private readonly maps: number[] = [];
  private readonly combine: number[] = [];
  private invalid = 0;

  recordBatch(first: number, count: number, present: boolean, map = false, projection = map): void {
    this.batches.push({ first, count, present, map, projection });
  }

  addGpu(timestamps: BigUint64Array, firstSample = 0): void {
    const batches = this.batches.filter(
      (batch) =>
        batch.first >= firstSample &&
        batch.first + batch.count <= firstSample + timestamps.length / 8,
    );
    const presented = new Set(
      batches.filter((batch) => batch.present).map((batch) => batch.first + batch.count - 1),
    );
    const mapped = new Set(
      batches
        .filter((batch) => batch.map)
        .flatMap((batch) => Array.from({ length: batch.count }, (_, i) => batch.first + i)),
    );
    const projected = new Set(
      batches
        .filter((batch) => batch.projection)
        .flatMap((batch) => Array.from({ length: batch.count }, (_, i) => batch.first + i)),
    );
    const valid: boolean[] = [];
    const durations: number[] = [];
    for (let i = 0; i + 7 < timestamps.length; i += 8) {
      const a = timestamps[i] as bigint;
      const b = timestamps[i + 1] as bigint;
      const c = timestamps[i + 6] as bigint;
      const d = timestamps[i + 7] as bigint;
      const hasMap = mapped.has(firstSample + i / 8);
      const m0 = timestamps[i + 2] as bigint;
      const m1 = timestamps[i + 3] as bigint;
      const f0 = timestamps[i + 4] as bigint;
      const f1 = timestamps[i + 5] as bigint;
      const hasProjection = projected.has(firstSample + i / 8);
      const end = hasMap ? f1 : b;
      const hasPresentation = presented.has(firstSample + i / 8);
      const accepted =
        a <= b &&
        (!hasMap || (b <= f0 && f0 <= f1)) &&
        (!hasProjection || (b <= m0 && m0 <= m1 && m1 <= f0)) &&
        (!hasPresentation || (end <= c && c <= d));
      valid.push(accepted);
      if (!accepted) {
        this.invalid++;
        continue;
      }
      const duration = Number(b - a) / 1e6;
      durations.push(Number(end - a) / 1e6);
      if (hasMap) {
        if (hasProjection) this.maps.push(Number(m1 - m0) / 1e6);
        this.combine.push(Number(f1 - f0) / 1e6);
      }
      this.compute.push(duration);
      if (hasPresentation) this.presentation.push(Number(d - c) / 1e6);
    }
    for (const batch of batches) {
      const first = batch.first - firstSample;
      const end = first + batch.count;
      const a = timestamps[first * 8] as bigint;
      const b = timestamps[(end - 1) * 8 + (batch.present ? 7 : batch.map ? 5 : 1)] as bigint;
      if (b >= a && valid.slice(first, end).every(Boolean)) this.span.push(Number(b - a) / 1e6);
    }
    this.latestSampleMs = durations.length
      ? durations.reduce((sum, value) => sum + value, 0) / durations.length
      : null;
  }

  snapshot(supported: boolean, enabled: boolean) {
    return {
      supported,
      enabled,
      readbackBatchSize: TIMING_BATCH_SIZE,
      measuredSamples: this.compute.length,
      invalidSamples: this.invalid,
      measuredPresentations: this.presentation.length,
      measuredBatches: this.span.length,
      cpuSamples: this.sampleCounts.reduce((sum, count) => sum + count, 0),
      cpuBatches: this.cpuEncode.length,
      readbackBatches: this.readback.length,
      compute: summarize(this.compute),
      measuredMapSamples: this.maps.length,
      occlusionMap: summarize(this.maps),
      mapCombine: summarize(this.combine),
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
// Mapping happens once per 32-sample readback batch after a work-batch completion wait.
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

  writes(
    sample: number,
    pass: 'compute' | 'presentation' | 'map' | 'combine',
    begin = true,
    end = true,
  ): GPUComputePassTimestampWrites {
    const index =
      (sample % TIMING_BATCH_SIZE) * 8 + { compute: 0, map: 2, combine: 4, presentation: 6 }[pass];
    return {
      querySet: this.queries,
      ...(begin ? { beginningOfPassWriteIndex: index } : {}),
      ...(end ? { endOfPassWriteIndex: index + 1 } : {}),
    };
  }

  resolveBatch(encoder: GPUCommandEncoder, sample: number, target: number): number {
    const count = (sample % TIMING_BATCH_SIZE) + 1;
    if (count !== TIMING_BATCH_SIZE && sample + 1 !== target) return 0;
    const bytes = count * 8 * 8;
    encoder.resolveQuerySet(this.queries, 0, count * 8, this.resolve, 0);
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
