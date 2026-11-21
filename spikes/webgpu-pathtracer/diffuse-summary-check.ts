import assert from 'node:assert/strict';
import { buildBvh } from './bvh.js';
import { buildDiffuseSummaries, validateIndirect } from './diffuse-summary.js';
const positions = new Float32Array(8 * 12);
const packed = new Float32Array(8 * 36);
for (let i = 0; i < 8; i++)
  for (let v = 0; v < 3; v++) {
    const p = [
      [-1, -1, 0, 1],
      [1, -1, 0, 1],
      [0, 1, 0, 1],
    ][v] as number[];
    positions.set(p, i * 12 + v * 4);
    packed.set(p, i * 36 + v * 12);
    packed.set([0, 0, 1, 0, 0.5, 0.25, 0.75, 0], i * 36 + v * 12 + 4);
  }
const bvh = buildBvh(positions);
const original = packed.slice();
const result = buildDiffuseSummaries(packed, bvh);
assert.equal(result.eligible, 1);
assert.equal(result.data.length, bvh.nodeCount * 20);
assert.equal(result.data[3], 16);
assert.equal(result.data[7], 1);
assert.equal(result.data[15], 1);
assert.equal(result.data[19], 8);
assert.deepEqual(Array.from(result.data.slice(8, 11)), [0.5, 0.25, 0.75]);
assert.deepEqual(buildDiffuseSummaries(packed, bvh), result);
assert.deepEqual(packed, original);
const hdr = packed.slice();
for (let v = 0; v < 24; v++) hdr.set([2, -1, 0.5], v * 12 + 8);
assert.deepEqual(
  Array.from(buildDiffuseSummaries(hdr, bvh).data.slice(8, 11)),
  [1, 0, 0.5],
  'centroid albedo is clamped',
);
const partlyDegenerate = packed.slice();
partlyDegenerate.set(partlyDegenerate.subarray(0, 12), 12);
assert.equal(
  buildDiffuseSummaries(partlyDegenerate, bvh).eligible,
  0,
  'partly degenerate clusters refine',
);
const mirror = packed.slice();
mirror[7] = 1;
assert.equal(buildDiffuseSummaries(mirror, bvh).eligible, 0, 'mirror descendants excluded');
const opposed = packed.slice();
for (let i = 4; i < 8; i++) {
  const a = opposed.slice(i * 36, i * 36 + 12);
  const c = opposed.slice(i * 36 + 24, i * 36 + 36);
  opposed.set(c, i * 36);
  opposed.set(a, i * 36 + 24);
}
assert.equal(buildDiffuseSummaries(opposed, bvh).eligible, 0, 'opposed normals refine');
assert.equal(
  buildDiffuseSummaries(new Float32Array(packed.length), bvh).eligible,
  0,
  'degenerate clusters refine',
);
for (const mode of ['paths', 'one-bounce', 'bvh-proxies']) validateIndirect(mode, 0.2, 4);
for (const value of ['unknown', null, 1]) assert.throws(() => validateIndirect(value, 0.2, 4));
assert.throws(() => validateIndirect('paths', 0, 4));
assert.throws(() => validateIndirect('paths', 0.2, 2));
console.log(
  'PASS: diffuse summary area, eligibility, representatives, determinism, mirror exclusion and controls',
);
