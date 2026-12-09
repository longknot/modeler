import assert from 'node:assert/strict';
import { buildHemisphereSecondary } from './hemisphere-secondary.js';
const packed = new Float32Array(36);
for (const [i, p] of [
  [0, [-1, -1, 1]],
  [1, [1, -1, 1]],
  [2, [0, 1, 1]],
] as const)
  packed.set([...p, 1, 0, 0, 1, 1, 0.5, 0.6, 0.7, 0], i * 12);
const patch = new Float32Array(60);
patch.set([-1, -1, 1, 1, 1, -1, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0]);
const outside = patch.slice();
for (const v of [0, 4, 8]) outside[v] = (outside[v] ?? 0) + 10;
const good = buildHemisphereSecondary(patch, packed, 0);
assert.equal(good.marked, 1);
assert.equal(patch[15], 1);
assert.deepEqual(Array.from(patch.slice(16, 19)), Array.from(new Float32Array([0.5, 0.6, 0.7])));
assert.equal(buildHemisphereSecondary(outside, packed, 0).marked, 0);
assert.equal(good.tree[0], 1);
assert.equal(good.tree[2], 1);
console.log('secondary finite panel metadata/tree PASS');
