import assert from 'node:assert/strict';
import { buildDepthPhotonCache } from './mesh-photon-data.js';
import { MESH_TARGET_LIMIT, buildMeshPhotonTargets } from './mesh-photon-targets.js';
const face = [
  -1, -1, 0, 1, 0, 0, 1, 1, 0.5, 0.6, 0.7, 0, 1, -1, 0, 1, 0, 0, 1, 1, 0.5, 0.6, 0.7, 0, 0, 1, 0, 1,
  0, 0, 1, 1, 0.5, 0.6, 0.7, 0,
];
const packed = new Float32Array(Array.from({ length: 10000 }, () => face).flat());
const targets = await buildMeshPhotonTargets(packed, [0, 0, 4], 0);
assert.ok(targets);
assert.equal(targets.count, 10000);
assert.equal(targets.data.length, 40000);
let previous = 0;
let total = 0;
for (let i = 0; i < targets.count; i++) {
  const q: number = targets.data[i * 4 + 1] ?? 0;
  const cdf: number = targets.data[i * 4 + 2] ?? 0;
  assert.ok(q > 0 && cdf > previous);
  assert.equal(q, Math.fround(cdf - previous));
  total += q;
  previous = cdf;
}
assert.equal(previous, 1);
assert.equal(total, 1);
const edge = await buildMeshPhotonTargets(packed, [4, 0, 0], 0);
assert.ok(edge?.data.every(Number.isFinite));
assert.equal(MESH_TARGET_LIMIT, 1000000);
assert.equal(await buildMeshPhotonTargets(packed, [0, 0, 4], 0, () => false), null);
await assert.rejects(() => buildMeshPhotonTargets(new Float32Array(face), [0, 0, 0], 0), /overlap/);
const records = new Float32Array(4 * 12);
for (let i = 0; i < 4; i++) records.set([0, 0, 0, i + 1, 0, 1, 0, 1, i + 1, 2, 3, 0], i * 12);
for (const indexed of [false, true]) {
  const cache = buildDepthPhotonCache(records, 0.2, 4, indexed);
  assert.equal(cache.count, 4);
  assert.equal(cache.data[3], -4);
  assert.deepEqual(cache.depthCounts, [1, 1, 1, 1]);
  for (let d = 0; d < 4; d++) {
    const start = (cache.data[4 + d] ?? 0) * 4;
    assert.equal(cache.data[start + 3], 1);
    const offset = (cache.data[start + 4] ?? 0) * 4 + start;
    assert.equal(cache.data[offset + 8], d + 1);
  }
}
const invalid = records.slice();
invalid[3] = 5;
assert.throws(() => buildDepthPhotonCache(invalid, 0.2, 4, true), /depth/);
let checks = 0;
assert.equal(
  await buildMeshPhotonTargets(packed, [0, 0, 4], 0, () => ++checks < 3),
  null,
  'Mid-build cancellation ignored',
);
const unequal = new Float32Array([...face, ...face.map((v, i) => (i % 12 < 3 ? v * 0.00001 : v))]);
const mixed = await buildMeshPhotonTargets(unequal, [0, 0, 4], 0);
assert.ok(mixed);
assert.ok((mixed.data[1] ?? 0) > (mixed.data[5] ?? 0));
assert.ok((mixed.data[5] ?? 0) > 0);
{
  const many = new Float32Array((MESH_TARGET_LIMIT + 1) * 36);
  for (let i = 0; i <= MESH_TARGET_LIMIT; i++) {
    many[i * 36 + 3] = 1;
    many[i * 36 + 7] = 3;
  }
  await assert.rejects(() => buildMeshPhotonTargets(many, [0, 0, 4], 0), /limit1000000/);
}
console.log('mesh target/depth-bank CPU checks PASS');
