import assert from 'node:assert/strict';
import {
  buildPyramidGrid,
  hemisphereRayBatchSize,
  pyramidDirection,
} from './hemisphere-projection.js';
for (const [s, t, expected] of [
  [0, 0, [0, 0, 1]],
  [1, 1, [1, 0, 0]],
  [-1, -1, [-1, 0, 0]],
  [1, -1, [0, 1, 0]],
  [-1, 1, [0, -1, 0]],
] as const) {
  const d = pyramidDirection(s, t);
  d.forEach((v, i) => assert.ok(Math.abs(v - (expected[i] ?? 0)) < 1e-12));
}
for (const size of [8, 16] as const) {
  const grid = buildPyramidGrid(size);
  assert.equal(grid.byteLength, 4096);
  let weight = 0;
  let cosineMoment = 0;
  let floorWeight = 0;
  for (let i = 0; i < size * size; i++) {
    const [x = 0, y = 0, z = 0, w = 0] = grid.subarray(i * 4, i * 4 + 4);
    assert.ok([x, y, z, w].every(Number.isFinite));
    assert.ok(z > 0 && w > 0);
    assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-7);
    const denominator = Math.abs(x) + Math.abs(y) + z;
    assert.ok(Math.abs((x + y) / denominator - ((2 * ((i % size) + 0.5)) / size - 1)) < 1e-7);
    assert.ok(
      Math.abs((x - y) / denominator - (1 - (2 * (Math.floor(i / size) + 0.5)) / size)) < 1e-7,
    );
    const opposite = grid.subarray((size * size - 1 - i) * 4);
    assert.equal(w, opposite[3]);
    assert.equal(z, opposite[2]);
    assert.ok(Math.abs(x + (opposite[0] ?? 0)) < 1e-7);
    assert.ok(Math.abs(y + (opposite[1] ?? 0)) < 1e-7);
    weight += w;
    cosineMoment += w * z;
    if (x * Math.sin(Math.PI / 8) + y * Math.cos(Math.PI / 8) < 0) floorWeight += w;
  }
  assert.ok(Math.abs(weight - Math.PI) < 1e-6, 'Constant radiance integrates to PI');
  assert.ok(Math.abs(floorWeight - Math.PI / 2) < 1e-6, 'Axis floor has half the weight');
  assert.ok(Math.abs(cosineMoment - (2 * Math.PI) / 3) < 0.03, 'Cosine radiance quadrature');
  assert.ok(grid.subarray(size * size * 4).every((v) => v === 0));
}
assert.throws(() => buildPyramidGrid(12), /8 or 16/);
console.log('Pyramid grid mapping, weights, symmetry and analytic moments PASS');

for (const size of [8, 16])
  for (const patches of [0, 1, 20000, 20001, 200000, 200001, 550000]) {
    const batch = hemisphereRayBatchSize(size, patches);
    const cap = patches <= 20000 ? 16384 : patches <= 200000 ? 4096 : 512;
    assert.ok(batch >= 1 && batch <= 64 && batch * size * size <= cap);
  }
assert.equal(hemisphereRayBatchSize(16, 6214), 64);
