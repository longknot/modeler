import assert from 'node:assert/strict';
import test from 'node:test';
import { createModeler } from '../../dist/modeler.es.js';
import { scene } from './examples.mjs';
import { grid } from './height.mjs';
import { box, join, planeOffset, unmatched } from './joins.mjs';

const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x} vs ${y}`);
const z = [0, 0, 1];
const x = [1, 0, 0];
const y = [0, 1, 0];
const a = [0, 0, 0];
const b = [1, 0, 0];
const tri = (ids, p, n, h, group = 1) => ({
  ids,
  p,
  n: p.map(() => n),
  faces: [0, 1, 2],
  uv: [
    [0, 0],
    [1, 0],
    [0, 1],
  ],
  group,
  image: grid(2, 2, () => h),
  amplitude: 1,
  midpoint: 0,
});
const left = tri([0, 1, 2], [a, b, y], z, 0.25);
const right = tri([1, 0, 3], [b, a, [0, -1, 0]], z, 0.5);
const make = (charts, policy = 'planes', level = 2) => join(charts, level, 'bilinear', policy);
test('[DSP-S006] reversed edges share their lattice only by explicit IDs', () => {
  const { stats } = make([left, right]);
  assert.equal(stats.joined, 5);
  assert.equal(stats.gap, 0);
  near(stats.error, 0.125);
  assert.equal(make([left, { ...left, ids: [4, 5, 6] }]).stats.joined, 0);
  assert.throws(() => make([left, { ...right, ids: [0, 1, 3] }]), /position/);
  assert.throws(() => make([left, right], 'planes', 8), /budget/);
  assert.throws(() => make([left, right], 'planes', -1), /budget/);
});
test('[DSP-S007] shortest intersection, unequal distances and conflicting copies', () => {
  const solve = (...pairs) => planeOffset(pairs.map(([n, h]) => ({ n, h })));
  const slant = [0.6, 0.8, 0];
  const { offset } = solve([x, 0.1], [slant, 0.22]);
  near(offset[0], 0.1);
  near(offset[1], 0.2);
  near(offset[2], 0);
  assert.deepEqual(solve([x, 0.5], [y, 0.25], [z, 0.75], [x, 0.25]).offset, [0.375, 0.25, 0.75]);
  for (const rows of [
    [
      [x, 1],
      [[-1, 0, 0], 1],
    ],
    [
      [x, 1],
      [[-Math.cos(1e-7), Math.sin(1e-7), 0], 1],
    ],
    [
      [x, 1],
      [[-0.96, 0.28, 0], 1],
    ],
    [
      [x, 1],
      [y, 1],
      [z, 1],
      [slant, 1],
    ],
    [
      [x, 1],
      [y, 1],
      [slant, 1],
    ],
  ]) {
    const r = solve(...rows);
    assert.ok(r.fallback);
    for (let i = 0; i < 3; i++)
      near(r.offset[i], rows.reduce((s, [n, h]) => s + n[i] * h, 0) / rows.length);
  }
  const back = tri([1, 0, 4], [b, a, y], [0, 0, -1], 0.25, 2);
  assert.equal(make([left, back]).stats.fallbacks, 5);
});
test('[DSP-S007] independent, pinned, averaged and intersected right angle', () => {
  const side = tri([1, 0, 3], [b, a, z], y, 0.5, 2);
  for (const [policy, expected] of Object.entries({
    split: [0, 0, 0.25],
    pin: a,
    mean: [0, 0.25, 0.125],
    planes: [0, 0.5, 0.25],
  })) {
    const { mesh, stats } = make([left, side], policy, 0);
    assert.deepEqual([...mesh.positions.slice(0, 3)], expected);
    assert.deepEqual([...mesh.positions.slice(6, 9)], [0, 1, 0.25]);
    near(stats.gap, policy === 'split' ? Math.hypot(0.25, 0.5) : 0);
  }
});
test('[DSP-S008] shared smooth shading across conflicting heights, UV and crease splits', () => {
  const { mesh } = make([left, right], 'planes', 0);
  assert.deepEqual([...mesh.positions.slice(0, 3)], [0, 0, 0.375]);
  assert.deepEqual([...mesh.uvs.slice(0, 2)], [0, 0]);
  assert.deepEqual([...mesh.uvs.slice(8, 10)], [1, 0]);
  assert.deepEqual(mesh.normals.slice(0, 3), mesh.normals.slice(12, 15));
  const side = tri([1, 0, 3], [b, a, z], y, 0.5, 2);
  const hard = make([left, side], 'planes', 0).mesh;
  assert.deepEqual([...hard.normals.slice(0, 3)], z);
  assert.deepEqual([...hard.normals.slice(12, 15)], y);
  // Double the area on the right, with a different slope. Averaging unit
  // normals, or leaving a split at the UV boundary, gives another result.
  const ramp = { ...right, p: [b, a, [0, -2, 0]], image: grid(2, 2, (_, v) => 0.5 + 0.25 * v) };
  const smooth = make([left, ramp], 'planes', 0).mesh;
  const normal = smooth.normals.slice(0, 3);
  assert.deepEqual(normal, smooth.normals.slice(12, 15));
  near(normal[1] / normal[2], 0.5 / 3);
  const uvOnly = make([left, { ...right, image: left.image }]);
  near(uvOnly.stats.error, 0);
  for (const h of [1, 1.25])
    assert.throws(() => make([left, { ...side, amplitude: h * 2 }], 'planes', 0), /fold|collapse/i);
  for (const amplitude of [Number.NaN, 1e50])
    assert.throws(() => make([{ ...left, amplitude }]), /Invalid/);
});

// Read the engine's actual little-endian binary STL and indexed, interleaved GLB.
function stlPositions(data) {
  const v = new DataView(data.buffer, data.byteOffset);
  return Float32Array.from({ length: v.getUint32(80, true) * 9 }, (_, i) =>
    v.getFloat32(96 + Math.floor(i / 9) * 50 + (i % 9) * 4, true),
  );
}
function glbPositions(data) {
  const v = new DataView(data.buffer, data.byteOffset);
  const size = v.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + size)));
  const prim = doc.meshes[0].primitives[0];
  function stream(id, type) {
    const a = doc.accessors[id];
    const b = doc.bufferViews[a.bufferView];
    assert.equal(a.componentType, type);
    return {
      start: 28 + size + (b.byteOffset ?? 0) + (a.byteOffset ?? 0),
      stride: b.byteStride ?? 4,
      count: a.count,
    };
  }
  const p = stream(prim.attributes.POSITION, 5126);
  const indices = stream(prim.indices, 5125);
  return Float32Array.from({ length: indices.count * 3 }, (_, i) => {
    const k = v.getUint32(indices.start + Math.floor(i / 3) * indices.stride, true);
    return v.getFloat32(p.start + p.stride * k + (i % 3) * 4, true);
  });
}
test('[DSP-S009] edge pairing survives real GLB and STL exports under every joined policy', () => {
  const backend = {
    capturePixels() {
      throw Error('No GPU');
    },
    resize() {},
    dispose() {},
    isAvailable: () => true,
    upload() {},
    render() {},
  };
  for (const policy of ['split', 'pin', 'mean', 'planes']) {
    const { mesh, stats } = join(box(0.16), 4, 'spline', policy);
    assert.equal(stats.gap > 0, policy === 'split');
    assert.equal(stats.unmatched > 0, policy === 'split');
    assert.equal(stats.fallbacks, 0);
    if (policy === 'planes') {
      assert.ok(stats.compatibleError < 1e-6);
      assert.ok(stats.error > 0.01);
    }
    const view = createModeler({ backend, meshes: { Relief: mesh } });
    try {
      const result = view.compile(scene({ camera: [2, 2, 3], color: [1, 1, 1] }));
      assert.ok(result.ok, JSON.stringify(result.diagnostics));
      for (const actual of [stlPositions(view.exportSTL()), glbPositions(view.exportGLB())]) {
        assert.deepEqual(actual, mesh.positions);
        assert.equal(unmatched(actual), stats.unmatched);
      }
    } finally {
      view.dispose();
    }
  }
});

test('[DSP-S010] a fixed inward displacement can fold as the first interior row gets closer', () => {
  for (const [a, level] of [
    [-0.16, 3],
    [-0.08, 4],
    [-0.04, 5],
    [-0.02, 6],
  ]) {
    const charts = box(a);
    assert.equal(join(charts, level - 1, 'spline', 'planes').stats.unmatched, 0);
    assert.throws(() => join(charts, level, 'spline', 'planes'), /Folded or collapsed/);
  }
});

test('[DSP-S008] reject overflowing UVs and heights even when the join is pinned', () => {
  const charts = box(0.16);
  charts[0].uv[0] = [1e50, 0];
  assert.throws(() => make(charts), /Invalid UV/);
  const pinned = box(0.16);
  pinned[0].amplitude = Number.MAX_VALUE;
  pinned[0].midpoint = -2;
  assert.throws(() => make(pinned, 'pin', 0), /Invalid height/);
});
