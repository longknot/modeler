import assert from 'node:assert/strict';
import { TimingRun, summarize } from './timing.js';

assert.equal(summarize([]), null, 'unmeasured durations are unavailable, not zero');
const values = Array.from({ length: 20 }, (_, i) => 20 - i);
assert.deepEqual(summarize(values), { totalMs: 210, meanMs: 10.5, minMs: 1, maxMs: 20, p95Ms: 19 });
assert.equal(values[0], 20, 'summaries do not mutate recorded samples');
const run = new TimingRun();
// Above Number.MAX_SAFE_INTEGER: subtract timestamps as bigint before conversion.
const origin = 2n ** 60n;
run.addGpu(new BigUint64Array([origin, origin + 2000000n, origin + 2500000n, origin + 3000000n]));
run.addGpu(new BigUint64Array([7n, 7n, 7n, 7n]));
run.addGpu(new BigUint64Array([20n, 19n, 22n, 23n]));
const snapshot = run.snapshot(true, true);
assert.equal(snapshot.measuredSamples, 2, 'quantized zero intervals remain valid');
assert.equal(snapshot.invalidSamples, 1, 'nonmonotonic groups are excluded');
assert.equal(snapshot.compute?.totalMs, 2);
assert.equal(snapshot.presentation?.totalMs, 0.5);
assert.equal(snapshot.gpuSpan?.totalMs, 3, 'span includes the inter-pass gap');
assert.equal(snapshot.compute?.meanMs, 1);
assert.equal(new TimingRun().snapshot(true, true).measuredSamples, 0, 'new revisions start empty');
assert.equal(new TimingRun().snapshot(false, false).compute, null);
console.log('PASS: timing summaries, bigint deltas, quantization, invalid timestamps, reset');
