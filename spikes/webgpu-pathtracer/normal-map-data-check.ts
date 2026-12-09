import assert from 'node:assert/strict';
import { buildBvh } from './bvh.js';
import {
  buildMaterialNormalMaps,
  buildNormalMapData,
  normalBin,
  normalDirections,
  validateNormalMaps,
} from './normal-map-data.js';

function fixture(subdivide = false) {
  const vertices = subdivide
    ? [
        [0, 0, 0],
        [0.2, 0, 0],
        [0, 0.2, 0],
        [0.2, 0, 0],
        [0.2, 0.2, 0],
        [0, 0.2, 0],
      ]
    : [
        [0, 0, 0],
        [0.2, 0, 0],
        [0, 0.2, 0],
        [0, 0, 0],
        [0.2, 0, 0],
        [0, 0.2, 0],
      ];
  const positions = new Float32Array(24);
  const packed = new Float32Array(72);
  vertices.forEach((p, i) => {
    positions.set([...p, 1], i * 4);
    packed.set([...p, 1, 0, 0, 1, 0, 0.8, 0.4, 0.2, 1], i * 12);
  });
  return { positions, packed, bvh: buildBvh(positions) };
}
for (const size of [4, 8]) {
  const dirs = normalDirections(size);
  const bins = size * size * 2;
  assert.equal(dirs.length, 128 * 4);
  for (const n of [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
    [0.3, -0.5, 0.7],
  ]) {
    const a = normalBin(n, size);
    const b = normalBin(
      n.map((v) => -v),
      size,
    );
    assert.notEqual(a, b);
    for (let j = 0; j < 3; j++)
      assert.ok(Math.abs((dirs[a * 4 + j] ?? 0) + (dirs[b * 4 + j] ?? 0)) < 1e-6);
  }
  for (let i = 0; i < bins; i++) {
    assert.ok(Math.abs(Math.hypot(...dirs.slice(i * 4, i * 4 + 3)) - 1) < 1e-6);
    assert.equal(normalBin(Array.from(dirs.slice(i * 4, i * 4 + 3)), size), i);
  }
  const f = fixture();
  const a = buildNormalMapData(f.packed, f.bvh, size, 0.4);
  assert.equal(a.clusters, 1);
  assert.equal(a.mappedTriangles, 2);
  assert.equal(a.entries, 4);
  assert.equal(a.binCount, bins);
  const cells = a.config[6] as number;
  const area = Array.from({ length: bins }, (_, i) => a.data[(cells + i) * 4 + 3] ?? 0).reduce(
    (x, y) => x + y,
    0,
  );
  assert.ok(Math.abs(area - 0.08) < 1e-7, 'Two sides preserve total area');
  const scaled = fixture();
  for (let t = 0; t < 2; t++)
    for (let vertex = 0; vertex < 3; vertex++)
      for (let j = 0; j < 3; j++)
        scaled.packed[t * 36 + vertex * 12 + j] =
          (scaled.packed[t * 36 + vertex * 12 + j] ?? 0) * 2;
  for (let vertex = 0; vertex < 6; vertex++)
    for (let j = 0; j < 3; j++)
      scaled.positions[vertex * 4 + j] = (scaled.positions[vertex * 4 + j] ?? 0) * 2;
  const scaledData = buildNormalMapData(scaled.packed, buildBvh(scaled.positions), size, 0.8);
  const scaledCells = scaledData.config[6] ?? 0;
  const scaledArea = Array.from(
    { length: bins },
    (_, i) => scaledData.data[(scaledCells + i) * 4 + 3] ?? 0,
  ).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(scaledArea - area * 4) < 1e-6, 'World-space area scales quadratically');
  const repeated = buildNormalMapData(f.packed, f.bvh, size, 0.4);
  assert.deepEqual(a.data, repeated.data, 'Deterministic data');
  assert.ok(a.persistentBytes < a.data.byteLength, 'Scratch separated from persistent data');
  assert.throws(() => buildNormalMapData(f.packed, f.bvh, size, 0.4, 16), /budget/);
  const small = buildNormalMapData(f.packed, f.bvh, size, 0.2);
  assert.equal(small.clusters, 0, 'Oversized leaves fall back');
  f.packed[7] = 1;
  assert.equal(
    buildNormalMapData(f.packed, f.bvh, size, 0.4).clusters,
    0,
    'Mixed material rejected',
  );
  f.packed[7] = 2;
  assert.throws(() => buildNormalMapData(f.packed, f.bvh, size, 0.4), /BALL/);
  const sub = fixture(true);
  const divided = buildNormalMapData(sub.packed, sub.bvh, size, 0.4);
  assert.deepEqual(
    a.data.slice(cells * 4, (cells + bins) * 4),
    divided.data.slice(cells * 4, (cells + bins) * 4),
    'Same planar area survives different triangulation',
  );
  const materialOriginal = buildMaterialNormalMaps(fixture().packed, f.bvh, size, 0.4);
  const materialDivided = buildMaterialNormalMaps(sub.packed, sub.bvh, size, 0.4);
  for (let i = cells * 4; i < (cells + bins) * 4; i++)
    assert.ok(
      Math.abs((materialOriginal.data[i] ?? 0) - (materialDivided.data[i] ?? 0)) < 1e-7,
      'Constant material subdivision invariance',
    );
  const degenerate = fixture();
  degenerate.packed.fill(0);
  assert.equal(buildNormalMapData(degenerate.packed, degenerate.bvh, size, 0.4).clusters, 0);
}
for (const args of [
  [4, 0.4, 0.8, 4],
  [8, 0.2, 0.4, 16],
])
  validateNormalMaps(args[0] ?? 0, args[1] ?? 0, args[2] ?? 0, args[3] ?? 0);
for (const args of [
  [16, 0.4, 0.8, 4],
  [4, 0, 0.8, 4],
  [4, 0.4, 1, 4],
  [4, 0.4, 0.8, 3],
])
  assert.throws(() => validateNormalMaps(args[0] ?? 0, args[1] ?? 0, args[2] ?? 0, args[3] ?? 0));
console.log('Normal-map directions, antipodes, area, frontier, materials and budget PASS');
