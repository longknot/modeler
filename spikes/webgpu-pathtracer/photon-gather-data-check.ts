import assert from 'node:assert/strict';
import { buildPhotonCache, indexPhotonCells } from './photon-data.js';
const records = new Float32Array([
  0, 0, 0, 0, 0, 1, 0, 1, 1, 2, 3, 0, 1.4, 0, 0, 0, 0, 1, 0, 1, 4, 5, 6, 0, -1.4, 0, 0, 0, 0, 1, 0,
  1, 7, 8, 9, 0, 0.1, 0, 0, 0, 0, 1, 0, 1, 10, 11, 12, 0,
]);
const original = buildPhotonCache(records, 0.2, 4).data;
const indexed = indexPhotonCells(original);
assert.ok((indexed[7] ?? 0) > 0);
assert.equal(indexed[3], 4);
assert.deepEqual(indexPhotonCells(original), indexed);
const cells = indexed[7] ?? 0;
let visited = 0;
for (let b = 0; b < (indexed[2] ?? 0); b++) {
  const at = (2 + b) * 4;
  for (let group = 0; group < (indexed[at + 3] ?? 0); group++) {
    const start = (cells + ((indexed[at + 2] ?? 0) + group) * 2) * 4;
    const first = indexed[start + 3] ?? 0;
    const count = indexed[start + 4] ?? 0;
    for (let i = first; i < first + count; i++) {
      const p = ((indexed[4] ?? 0) + i * 3) * 4;
      assert.deepEqual(
        [indexed[p + 3], indexed[p + 7], indexed[p + 11]],
        Array.from(indexed.subarray(start, start + 3)),
      );
      visited++;
    }
  }
}
assert.equal(visited, 4);
assert.equal(indexPhotonCells(buildPhotonCache(new Float32Array(), 0.2, 1).data)[3], 0);
console.log('indexed photon cell checks PASS');
