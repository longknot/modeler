import assert from 'node:assert/strict';
import { buildBvh } from './bvh.js';
import { buildHemisphereGeometry, validateHemisphere } from './hemisphere-data.js';
const triangle = (x: number, material: number) => [
  x,
  0,
  0,
  0,
  0,
  0,
  1,
  material,
  0.4,
  0.5,
  0.6,
  1,
  x + 0.1,
  0,
  0,
  0,
  0,
  0,
  1,
  material,
  0.4,
  0.5,
  0.6,
  1,
  x,
  0.1,
  0,
  0,
  0,
  0,
  1,
  material,
  0.4,
  0.5,
  0.6,
  1,
];
const packed = new Float32Array([...triangle(0, 1), ...triangle(0.11, 1), ...triangle(0.22, 0)]);
const positions = (data: Float32Array) =>
  Float32Array.from(
    { length: data.length / 3 },
    (_, i) => data[Math.floor(i / 4) * 12 + (i % 4)] ?? 0,
  );
const bvh = buildBvh(positions(packed));
for (const mode of ['bounds', 'patches'] as const) {
  const data = await buildHemisphereGeometry(packed, bvh, mode, 0.4);
  assert.ok(data);
  assert.ok(data.diffusePatches > 0);
  assert.ok(data.mirrorProxies > 0);
  assert.equal(data.sourceTriangles, 3);
  assert.equal(data.patches.length, (data.diffusePatches + data.mirrorProxies) * 60);
  assert.ok(data.patches.every(Number.isFinite));
  const again = await buildHemisphereGeometry(packed, bvh, mode, 0.4);
  assert.deepEqual(data.patches, again?.patches);
  for (let i = 0; i < data.patches.length; i += 60) {
    if (data.patches[i + 3] === 0)
      assert.deepEqual(
        Array.from(data.patches.slice(i + 16, i + 19)),
        Array.from(new Float32Array([0.4, 0.5, 0.6])),
      );
  }
}
assert.equal(await buildHemisphereGeometry(packed, bvh, 'bounds', 0.4, () => false), null);
assert.throws(() => validateHemisphere(12, 'bounds', 0.4));
assert.throws(() => validateHemisphere(16, 'random', 0.4));
assert.throws(() => validateHemisphere(16, 'bounds', 0));
const big = new Float32Array([
  0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, 2, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, 0, 2, 0, 0, 0, 0, 1, 0, 1,
  1, 1, 1,
]);
const split = await buildHemisphereGeometry(big, buildBvh(positions(big)), 'bounds', 0.4);
assert.ok(split && split.diffusePatches > 1);
for (let i = 0; i < split.patches.length; i += 60)
  for (const [a, b] of [
    [0, 4],
    [4, 8],
    [8, 0],
  ])
    assert.ok(
      Math.hypot(
        ...[0, 1, 2].map(
          (j) =>
            (split.patches[i + (a ?? 0) + j] as number) -
            (split.patches[i + (b ?? 0) + j] as number),
        ),
      ) <= 0.600001,
    );
console.log('hemisphere geometry CPU PASS');

const allMirror = new Float32Array([...triangle(0, 1), ...triangle(0.11, 1)]);
const mirrorBvh = buildBvh(positions(allMirror));
const box = await buildHemisphereGeometry(allMirror, mirrorBvh, 'bounds', 0.4);
const patch = await buildHemisphereGeometry(allMirror, mirrorBvh, 'patches', 0.4);
assert.equal(box?.mirrorProxies, 12);
assert.equal(patch?.mirrorProxies, 2);
assert.equal(box?.collapsedClusters, 1);
assert.equal(patch?.diffusePatches, 0);
assert.ok(box);
for (let i = 0; i < box.patches.length; i += 60)
  for (const v of [0, 4, 8]) {
    assert.ok((box.patches[i + v] ?? 0) >= -0.00002 && (box.patches[i + v] ?? 0) <= 0.21002);
    assert.ok(
      (box.patches[i + v + 1] ?? 0) >= -0.00002 && (box.patches[i + v + 1] ?? 0) <= 0.10002,
    );
  }
const reversed = new Float32Array(allMirror);
reversed.set(allMirror.subarray(48, 60), 36);
reversed.set(allMirror.subarray(36, 48), 48);
const fallback = await buildHemisphereGeometry(
  reversed,
  buildBvh(positions(reversed)),
  'patches',
  0.4,
);
assert.equal(fallback?.mirrorProxies, 12);
const giant = big.map((v, i) => (i % 12 < 3 ? v * 50 : v));
let checks = 0;
const cancelled = await buildHemisphereGeometry(
  giant,
  buildBvh(positions(giant)),
  'patches',
  0.4,
  () => ++checks < 3,
);
assert.equal(cancelled, null);
assert.equal(checks, 3);
console.log('hemisphere cluster reduction and subdivision cancellation PASS');
for (const tag of [2, 3]) {
  const ball = new Float32Array(36);
  ball.set([1, 2, 3, 0.5]);
  ball[7] = tag;
  ball.set([0.2, 0.4, 0.6], 8);
  const bounds = new Float32Array([0.5, 1.5, 2.5, 1, 1.5, 2.5, 3.5, 1, 1, 2, 3, 1]);
  const data = await buildHemisphereGeometry(ball, buildBvh(bounds), 'patches', 0.4);
  assert.ok(data);
  assert.equal(data.collapsedClusters, 0);
  if (tag === 2)
    assert.deepEqual(
      Array.from(data.patches.slice(16, 19)),
      Array.from(new Float32Array([0.2, 0.4, 0.6])),
    );
  assert.equal(tag === 3 ? data.mirrorProxies : data.diffusePatches, 224);
  for (let at = 0; at < data.patches.length; at += 60) {
    const p = data.patches;
    const normal = [p[at + 12] ?? 0, p[at + 13] ?? 0, p[at + 14] ?? 0];
    const center = [0, 1, 2].map(
      (j) => ((p[at + j] ?? 0) + (p[at + 4 + j] ?? 0) + (p[at + 8 + j] ?? 0)) / 3 - (j + 1),
    );
    assert.ok(
      normal.reduce((sum, n, j) => sum + n * (center[j] ?? 0), 0) > 0,
      'BALL proxy outward winding',
    );
    for (const v of [0, 4, 8])
      assert.ok(
        Math.abs(
          Math.hypot((p[at + v] ?? 0) - 1, (p[at + v + 1] ?? 0) - 2, (p[at + v + 2] ?? 0) - 3) -
            0.5,
        ) < 1e-6,
      );
  }
}
const diffuseCluster = new Float32Array(Array.from({ length: 32 }, () => triangle(0, 0)).flat());
const reduced = await buildHemisphereGeometry(
  diffuseCluster,
  buildBvh(positions(diffuseCluster)),
  'patches',
  0.4,
);
assert.equal(reduced?.diffusePatches, 2);
assert.equal(reduced?.mirrorProxies, 0);
assert.deepEqual(
  Array.from(reduced?.patches.slice(16, 19) ?? []),
  Array.from(new Float32Array([0.4, 0.5, 0.6])),
);
console.log('diffuse cluster and analytic BALL proxy checks PASS');
