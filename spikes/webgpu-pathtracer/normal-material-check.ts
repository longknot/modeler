import assert from 'node:assert/strict';
import { buildBvh } from './bvh.js';
import { buildMaterialNormalMaps, normalTriangleColour } from './normal-map-data.js';
import { packNormalCache } from './normal-storage.js';
const packed = new Float32Array(72);
const positions = new Float32Array(24);
for (let t = 0; t < 2; t++)
  for (let v = 0; v < 3; v++) {
    const p =
      [
        [0, 0, 0],
        [0.2, 0, 0],
        [0, 0.2, 0],
      ][v] ?? [];
    positions.set([...p, 1], t * 12 + v * 4);
    packed.set([...p, 1, 0, 0, 1, 0, ...(t === 0 ? [0.8, 0, 0] : [0, 0, 0.4]), 1], t * 36 + v * 12);
  }
const bvh = buildBvh(positions);
for (const size of [4, 8]) {
  const g = buildMaterialNormalMaps(packed, bvh, size, 0.4);
  assert.equal(g.data.byteLength, g.persistentBytes, 'No source records or GPU-bake scratch');
  assert.equal(g.config[11], 256);
  assert.equal(g.clusters, 1);
  const base = g.config[6] ?? 0;
  const cells = Array.from({ length: g.binCount }, (_, i) =>
    g.data.slice((base + i) * 4, (base + i + 1) * 4),
  ).filter((v) => (v[3] ?? 0) > 0);
  assert.equal(cells.length, 2, 'Two opposite normal hemispheres');
  for (const cell of cells) {
    assert.ok(Math.abs((cell[3] ?? 0) - 0.04) < 1e-7);
    assert.ok(Math.abs((cell[0] ?? 0) - 0.016) < 1e-7);
    assert.ok(Math.abs((cell[2] ?? 0) - 0.008) < 1e-7);
  }
  for (const format of ['dense', 'float', 'rgb8'] as const)
    assert.equal((packNormalCache(g.data, g.config, format).config[11] ?? 0) & 256, 256);
  const black = packed.slice();
  for (let v = 0; v < 6; v++) black.fill(0, v * 12 + 8, v * 12 + 11);
  const b = buildMaterialNormalMaps(black, bvh, size, 0.4);
  assert.equal(
    packNormalCache(b.data, b.config, 'rgb8').occupiedBins,
    2,
    'Dark material retains area',
  );
  assert.throws(() => buildMaterialNormalMaps(packed, bvh, size, 0.4, 16), /budget/);
}
console.log(
  'Material normal summaries: colour-area, two sides, black area, compact flags and no bake scratch PASS',
);

const affine = packed.slice();
[0.2, 0.4, 0.6].forEach((r, v) => {
  affine[v * 12 + 8] = r;
});
assert.ok(
  Math.abs((normalTriangleColour(affine, 0)[0] ?? 0) - 0.4) < 1e-7,
  'Affine colour average',
);
[-1, 0, 2].forEach((r, v) => {
  affine[v * 12 + 8] = r;
});
assert.ok(
  Math.abs((normalTriangleColour(affine, 0)[0] ?? 0) - (1 / 3 + 0.2 + 1) / 4) < 1e-7,
  'Clamped barycentric quadrature',
);
