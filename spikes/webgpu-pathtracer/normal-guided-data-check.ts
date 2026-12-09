import assert from 'node:assert/strict';
import { buildBvh } from './bvh.js';
import {
  buildSpecularNormalMaps,
  validateGuidedBalance,
  validateGuidedBudget,
} from './normal-guided-data.js';
import { packNormalCache } from './normal-storage.js';

const positions = new Float32Array([
  0, 0, 0, 1, 0.2, 0, 0, 1, 0, 0.2, 0, 1, 0.2, 0, 0, 1, 0.2, 0.2, 0, 1, 0, 0.2, 0, 1,
]);
const bvh = buildBvh(positions);
const packed = new Float32Array(72);
for (let v = 0; v < 6; v++)
  packed.set([...positions.slice(v * 4, v * 4 + 4), 0, 0, 1, 1, 0.8, 0.4, 0.2, 1], v * 12);
for (const size of [4, 8]) {
  const g = buildSpecularNormalMaps(packed, bvh, size, 0.4);
  assert.equal(g.clusters, 1, 'Homogeneous mirror cluster selected');
  assert.equal(g.mappedTriangles, 2);
  assert.equal(g.data.byteLength, g.persistentBytes, 'No radiance bake scratch');
  assert.equal(g.config[11], 768, 'Material + guide bits');
  const recoloured = packed.slice();
  for (let v = 0; v < 6; v++) recoloured.fill(0, v * 12 + 8, v * 12 + 11);
  assert.deepEqual(
    buildSpecularNormalMaps(recoloured, bvh, size, 0.4).data,
    g.data,
    'Guide moments independent of mirror tint',
  );
  for (const format of ['dense', 'float', 'rgb8'] as const) {
    const cache = packNormalCache(g.data, g.config, format);
    assert.equal((cache.config[11] ?? 0) & 768, 768, 'Guide flags survive storage packing');
  }
  const diffuse = packed.slice();
  for (let v = 0; v < 6; v++) diffuse[v * 12 + 7] = 0;
  assert.equal(
    buildSpecularNormalMaps(diffuse, bvh, size, 0.4).clusters,
    0,
    'Diffuse clusters excluded',
  );
  const mixed = packed.slice();
  mixed[7] = 0;
  const m = buildSpecularNormalMaps(mixed, bvh, size, 0.4);
  assert.equal(m.mappedTriangles, 1, 'Mixed BVH leaves summarize mirror triangles only');
  const lookup = (m.config[5] ?? 0) * 4;
  assert.equal(new Uint32Array(m.data.buffer)[lookup], 0xffffffff, 'Diffuse seed stays unmapped');
  const large = packed.map((v, i) => (i % 12 < 3 ? v * 20 : v));
  const largePositions = positions.map((v, i) => (i % 4 < 3 ? v * 20 : v));
  assert.equal(
    buildSpecularNormalMaps(large, buildBvh(largePositions), size, 0.4).mappedTriangles,
    2,
    'Large panels use leaf fallback',
  );
}
for (const k of [0, 1, 2, 4, 8]) validateGuidedBudget(k);
for (const k of [-1, 3, 0.5, Number.NaN]) assert.throws(() => validateGuidedBudget(k), /budget/);
console.log('Guided mirrors: material frontier, compact flags, no bake, budget validation PASS');

for (const value of [0, 0.5, 1]) validateGuidedBalance(value);
for (const value of [-0.1, 1.1, Number.NaN, Number.POSITIVE_INFINITY])
  assert.throws(() => validateGuidedBalance(value), /balance/);

// Same-bin normals with a 1:3 area ratio; misleading vertex normals/colours must not matter.
{
  const p = new Float32Array(72);
  const pos = new Float32Array(24);
  const ns = [
    [0.05, 0.02, 1],
    [0.1, 0.02, 1],
  ].map((n) => n.map((v) => v / Math.hypot(...n)));
  for (let t = 0; t < 2; t++) {
    const n = ns[t] ?? [];
    const scale = t === 0 ? 0.1 : Math.sqrt(3) * 0.1;
    const tangent = [n[2] ?? 0, 0, -(n[0] ?? 0)];
    const len = Math.hypot(...tangent);
    const u = tangent.map((v) => (v / len) * scale);
    const v = [
      (n[1] ?? 0) * (u[2] ?? 0) - (n[2] ?? 0) * (u[1] ?? 0),
      (n[2] ?? 0) * (u[0] ?? 0) - (n[0] ?? 0) * (u[2] ?? 0),
      (n[0] ?? 0) * (u[1] ?? 0) - (n[1] ?? 0) * (u[0] ?? 0),
    ];
    for (const [j, point] of [
      [0, [0, 0, 0]],
      [1, u],
      [2, v],
    ] as const) {
      pos.set([...point, 1], t * 12 + j * 4);
      p.set([...point, 1, 1, 0, 0, 1, 0, 0, 0, 1], t * 36 + j * 12);
    }
  }
  for (const size of [4, 8]) {
    const g = buildSpecularNormalMaps(p, buildBvh(pos), size, 0.4);
    const base = g.config[6] ?? 0;
    const expected = (ns[0] ?? []).map((v, j) => (v + 3 * (ns[1]?.[j] ?? 0)) / 4);
    let populated = 0;
    for (let b = 0; b < g.binCount; b++) {
      const at = (base + b) * 4;
      const A = g.data[at + 3] ?? 0;
      if (!A) continue;
      populated++;
      const moment = [0, 1, 2].map((j) => (2 * (g.data[at + j] ?? 0)) / A - 1);
      const sign = moment[2] ?? 0;
      moment.forEach((v, j) =>
        assert.ok(
          Math.abs(v - Math.sign(sign) * (expected[j] ?? 0)) < 2e-6,
          'Area-weighted oriented normal',
        ),
      );
    }
    assert.equal(populated, 2, 'Antipodal pair, original bins');
  }
}
