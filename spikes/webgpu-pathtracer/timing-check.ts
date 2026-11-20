import assert from 'node:assert/strict';
import { TimingRun, summarize } from './timing.js';

assert.equal(summarize([]), null, 'unmeasured durations are unavailable, not zero');
const values = Array.from({ length: 20 }, (_, i) => 20 - i);
assert.deepEqual(summarize(values), { totalMs: 210, meanMs: 10.5, minMs: 1, maxMs: 20, p95Ms: 19 });
assert.equal(values[0], 20, 'summaries do not mutate recorded samples');
const run = new TimingRun();
// Above Number.MAX_SAFE_INTEGER: subtract timestamps as bigint before conversion.
const origin = 2n ** 60n;
run.recordBatch(0, 1, true);
run.addGpu(
  new BigUint64Array([
    origin,
    origin + 2000000n,
    0n,
    0n,
    0n,
    0n,
    origin + 2500000n,
    origin + 3000000n,
  ]),
);
run.addGpu(new BigUint64Array([7n, 7n, 0n, 0n, 0n, 0n, 7n, 7n]));
run.addGpu(new BigUint64Array([20n, 19n, 0n, 0n, 0n, 0n, 22n, 23n]));
const snapshot = run.snapshot(true, true);
assert.equal(snapshot.measuredSamples, 2, 'quantized zero intervals remain valid');
assert.equal(snapshot.invalidSamples, 1, 'nonmonotonic groups are excluded');
assert.equal(snapshot.compute?.totalMs, 2);
assert.equal(snapshot.presentation?.totalMs, 0.5);
assert.equal(snapshot.gpuSpan?.totalMs, 3, 'span includes the inter-pass gap');
assert.equal(snapshot.compute?.meanMs, 1);
assert.equal(new TimingRun().snapshot(true, true).measuredSamples, 0, 'new revisions start empty');
assert.equal(new TimingRun().snapshot(false, false).compute, null);
const batched = new TimingRun();
batched.recordBatch(0, 2, false);
batched.recordBatch(2, 1, true);
batched.addGpu(
  new BigUint64Array([
    0n,
    2n,
    0n,
    0n,
    0n,
    0n,
    99n,
    1n,
    3n,
    5n,
    0n,
    0n,
    0n,
    0n,
    99n,
    1n,
    6n,
    8n,
    0n,
    0n,
    0n,
    0n,
    9n,
    10n,
  ]),
);
const batches = batched.snapshot(true, true);
assert.equal(batches.measuredSamples, 3, 'ignore unused presentation query slots');
assert.equal(batches.measuredPresentations, 1);
assert.equal(batches.measuredBatches, 2);
assert.equal(batches.compute?.totalMs, 6e-6);
assert.equal(batches.gpuSpan?.totalMs, 9e-6);
batched.recordBatch(32, 1, true);
batched.addGpu(new BigUint64Array([11n, 13n, 0n, 0n, 0n, 0n, 14n, 15n]), 32);
assert.equal(
  batched.snapshot(true, true).measuredPresentations,
  2,
  'later readback windows retain global sample indices',
);
console.log('PASS: timing summaries, bigint deltas, quantization, invalid timestamps, reset');

const maps = new TimingRun();
maps.recordBatch(0, 1, true, true);
maps.addGpu(new BigUint64Array([0n, 2n, 3n, 7n, 8n, 9n, 10n, 11n]));
const mapped = maps.snapshot(true, true);
assert.equal(mapped.occlusionMap?.totalMs, 4e-6);
assert.equal(mapped.mapCombine?.totalMs, 1e-6);
assert.equal(mapped.measuredMapSamples, 1);
assert.equal(maps.latestSampleMs, 9e-6, 'adaptation includes all compute stages and gaps');
assert.equal(mapped.gpuSpan?.totalMs, 11e-6);

const cached = new TimingRun();
cached.recordBatch(0, 1, true, true, false);
cached.addGpu(new BigUint64Array([0n, 2n, 99n, 1n, 3n, 4n, 5n, 6n]));
const cachedStats = cached.snapshot(true, true);
assert.equal(cachedStats.invalidSamples, 0, 'cached path ignores stale projection queries');
assert.equal(cachedStats.measuredMapSamples, 0);
assert.equal(cachedStats.mapCombine?.totalMs, 1e-6);
assert.equal(cached.latestSampleMs, 4e-6, 'cached adaptation excludes setup projection');
