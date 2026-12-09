import assert from 'node:assert/strict';
import { buildBvh } from './bvh.js';
import { buildSpecularNormalMaps } from './normal-guided-data.js';
import { packNormalCache } from './normal-storage.js';
for (const size of [4, 8])
  for (const radius of [0.5, 2]) {
    const packed = new Float32Array(36);
    packed.set([1, 2, 3, radius]);
    packed[7] = 3;
    const bvh = buildBvh(
      new Float32Array([
        1 - radius,
        2 - radius,
        3 - radius,
        1,
        1 + radius,
        2 + radius,
        3 + radius,
        1,
        1,
        2,
        3,
        1,
      ]),
    );
    const g = buildSpecularNormalMaps(packed, bvh, size, 0.4);
    assert.equal(g.clusters, 1);
    assert.equal(g.mappedTriangles, 1);
    const base = g.config[6] ?? 0;
    let area = 0;
    for (let bin = 0; bin < g.binCount; bin++) area += g.data[(base + bin) * 4 + 3] ?? 0;
    assert.ok(
      Math.abs(area - 4 * Math.PI * radius * radius) < area * 1e-5,
      'Sphere area counted once',
    );
    assert.equal(new Uint32Array(g.data.buffer)[(g.config[5] ?? 0) * 4], 0);
    assert.equal(g.data[0], 1 - radius);
    assert.equal(g.data[4], 1 + radius);
    for (const format of ['dense', 'float', 'rgb8'] as const)
      assert.ok(packNormalCache(g.data, g.config, format).occupiedBins > 0);
    packed[7] = 2;
    assert.equal(buildSpecularNormalMaps(packed, bvh, size, 0.4).clusters, 0);
  }
console.log(
  'Analytic BALL normal area, scaling, bounds, source lookup, storage and diffuse exclusion PASS',
);

// Original primitive IDs survive mixed triangle/BALL summaries.
{
  const packed = new Float32Array(108);
  packed.set([0, 0, 2, 1]);
  packed[7] = 3;
  const positions = new Float32Array(36);
  positions.set([-1, -1, 1, 1, 1, 1, 3, 1, 0, 0, 2, 1]);
  for (let t = 1; t < 3; t++)
    for (let v = 0; v < 3; v++) {
      const point =
        [
          [0, 0, 0],
          [0.2, 0, 0],
          [0, 0.2, 0],
        ][v] ?? [];
      packed.set([...point, 1, 0, 0, 1, 1, 0.8, 0.8, 0.8, 1], t * 36 + v * 12);
      positions.set([...point, 1], t * 12 + v * 4);
    }
  const g = buildSpecularNormalMaps(packed, buildBvh(positions), 8, 0.4);
  assert.equal(g.clusters, 2);
  const lookup = new Uint32Array(g.data.buffer).slice(
    (g.config[5] ?? 0) * 4,
    (g.config[5] ?? 0) * 4 + 3,
  );
  assert.deepEqual(Array.from(lookup), [1, 0, 0]);
  const base = g.config[6] ?? 0;
  for (let b = 0; b < g.binCount; b++) {
    const a = (base + g.binCount + b) * 4;
    const other = (base + 2 * g.binCount - 1 - b) * 4;
    assert.ok(Math.abs((g.data[a + 3] ?? 0) - (g.data[other + 3] ?? 0)) < 1e-6, 'Antipodal areas');
    for (let j = 0; j < 3; j++)
      assert.ok(
        Math.abs((g.data[a + j] ?? 0) + (g.data[other + j] ?? 0) - (g.data[a + 3] ?? 0)) < 1e-6,
        'Antipodal moments',
      );
  }
  assert.throws(() => buildSpecularNormalMaps(packed, buildBvh(positions), 8, 0.4, 1024), /budget/);
}
