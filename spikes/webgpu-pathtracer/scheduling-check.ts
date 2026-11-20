import assert from 'node:assert/strict';
import { batchSize, shouldPresent } from './scheduling.js';

assert.equal(batchSize(0, 128, 1, 0.1, true), 1, 'first preview is one sample');
assert.equal(batchSize(1, 128, 1, 0.1, true), 2, 'growth is bounded');
assert.equal(batchSize(3, 128, 2, 0.1, true), 4);
assert.equal(batchSize(7, 128, 4, 0.1, true), 8, 'hard sample cap');
assert.equal(batchSize(1, 128, 8, 18, true), 2, 'cost bounds work');
assert.equal(batchSize(1, 128, 8, 80, true), 1, 'slow samples stay interactive');
for (const cost of [0, Number.NaN, Number.POSITIVE_INFINITY])
  assert.equal(batchSize(1, 128, 8, cost, true), 1, 'unknown estimate is conservative');
assert.equal(batchSize(31, 128, 8, 0.1, true), 1, 'do not cross a query boundary');
assert.equal(batchSize(33, 35, 8, 0.1, true), 2, 'exact final partial budget');
assert.equal(batchSize(3, 128, 8, 0.1, false), 1, 'reference mode');
assert.equal(shouldPresent(0, 1, 128, 0, 0, true), true);
assert.equal(shouldPresent(1, 2, 128, 5, 5, true), false);
assert.equal(shouldPresent(1, 2, 128, 30, 25, true), true, 'include predicted GPU cost');
assert.equal(shouldPresent(1, 2, 128, 50, 0, true), true);
assert.equal(shouldPresent(33, 2, 35, 0, 0, true), true, 'final preview is unconditional');
assert.equal(shouldPresent(1, 1, 128, 0, 0, false), true);
console.log(
  'PASS: bounded adaptive batches, query boundaries, first/final previews and reference mode',
);
