import assert from 'node:assert/strict';
import { buildBvh } from './bvh.js';
import { buildHemisphereGeometry } from './hemisphere-data.js';
const packed = new Float32Array(72);
for (let t = 0; t < 2; t++)
  for (let v = 0; v < 3; v++)
    packed.set(
      [
        t * 10 + (v === 1 ? 3 : 0),
        v === 2 ? 4 : 0,
        0,
        0,
        0,
        0,
        1,
        t,
        v * 0.5,
        1 - v * 0.5,
        v * 0.25,
        1,
      ],
      t * 36 + v * 12,
    );
const positions = Float32Array.from(
  { length: packed.length / 3 },
  (_, i) => packed[Math.floor(i / 4) * 12 + (i % 4)] ?? 0,
);
const bvh = buildBvh(positions);
const data = await buildHemisphereGeometry(packed, bvh, 'source', 0.4, () => true, true);
assert.ok(data);
assert.equal(data.collapsedClusters, 0);
assert.equal(data.patches.length, 120);
assert.equal(data.diffusePatches, 1);
assert.equal(data.mirrorProxies, 1);
for (let i = 0; i < 2; i++) {
  const at = i * 60;
  const source: number = data.patches[at + 3] === 1 ? 36 : 0;
  for (let v = 0; v < 3; v++)
    assert.deepEqual(
      data.patches.slice(at + v * 4, at + v * 4 + 3),
      packed.slice(source + v * 12, source + v * 12 + 3),
    );
  assert.deepEqual(Array.from(data.patches.slice(at + 12, at + 15)), [0, 0, 1]);
  assert.deepEqual(data.patches.slice(at + 16, at + 19), new Float32Array([0.5, 0.5, 0.25]));
}
assert.deepEqual(await buildHemisphereGeometry(packed, bvh, 'source', 0.2, () => true, true), data);
await assert.rejects(
  buildHemisphereGeometry(packed, bvh, 'source', 0.4, () => true, false, 1),
  /exceeds/,
);
assert.equal(await buildHemisphereGeometry(packed, bvh, 'source', 0.4, () => false), null);
const coarse = await buildHemisphereGeometry(packed, bvh, 'patches', 0.4);
assert.ok(coarse && coarse.diffusePatches > 1);
const ball = new Float32Array([0, 0, 0, 1, 0, 0, 1, 2, 0.3, 0.6, 0.9, 1, ...Array(24).fill(0)]);
const sphere = await buildHemisphereGeometry(
  ball,
  buildBvh(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1])),
  'source',
  0.4,
);
assert.equal(sphere?.diffusePatches, 224);
assert.deepEqual(
  sphere,
  await buildHemisphereGeometry(
    ball,
    buildBvh(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1])),
    'source',
    0.2,
  ),
);

await assert.rejects(
  buildHemisphereGeometry(
    ball,
    buildBvh(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1])),
    'source',
    0.4,
    () => true,
    false,
    223,
  ),
  /exceeds/,
);

console.log('Source geometry preservation, colors, normals, capacity, cancellation and BALL PASS');
