import assert from 'node:assert/strict';
import validator from 'gltf-validator';
import { exportGLB } from '../../src/index.ts';
import { triangulate } from '../face-subdivision/subdivide.mjs';
import { addFraction } from '../face-subdivision/sum.mjs';
import { cartesian, dot, normal, point } from '../folded-seam/fold.mjs';
import { adapt } from '../mdg-intersection/adapter.mjs';
import { auditBuffers, auditShell, auditSurface, number } from '../tetra-section/section.mjs';
import { at, examples, fork } from './cases.mjs';
import { stabilize } from './diagonals.mjs';
import {
  auditComponents,
  crossing,
  defer,
  inside,
  intersect,
  operand,
  output,
  partition,
} from './intersect.mjs';
import { pairs, rayCandidates, tree } from './spatial.mjs';
// After translation by the first vertex, two exact corners on the upper
// boundary collapse in binary64. Both must survive the retry in order.
const w = 1n << 64n;
const cap = [
  [-w, 0n],
  [w, 0n],
  [w, w],
  [10n, w + 1n],
  [0n, w],
  [-w, w],
].map(([x, y]) => ({ x, y, w }));
const rings = [[0, 1, 2, 3, 4, 5]];
assert.throws(() => triangulate(cap, rings), /Earcut did not preserve/);
const retry = triangulate(cap, rings, defer);
assert(retry.retried);
assert.equal(retry.restored, 2);
assert.equal(retry.triangles.length, 4);
for (const i of [2, 3, 4]) {
  assert(retry.triangles.some((t) => t.includes(i) && t[(t.indexOf(i) + 1) % 3] === i + 1));
}
// The exact corner just below x=y rounds onto the internal diagonal.
// Changing that diagonal can preserve both triangles without moving a point.
const skinny = [
  [0, 0, 0],
  [1, 1 - 2 ** -28, 0],
  [2, 2, 0],
  [0, 3, 0],
].map(point);
const thin = [
  [0, 1, 2],
  [0, 2, 3],
];
const fixed = structuredClone(thin);
assert.equal(stabilize(skinny, fixed), 1);
assert(fixed.every((t) => t.includes(1) && t.includes(3)));
assert.equal(stabilize(skinny, fixed), 0);
assert.equal(stabilize(skinny, [thin[0]]), 0);
const a = operand(fork);
assert.deepEqual(addFraction([3n, 14n], [-6n, 28n]), [0n, 1n]);
assert.deepEqual(addFraction([2n, 15n], [6n, 10n]), [11n, 15n]);
assert.deepEqual(addFraction([-1n, 6n], [-1n, 3n]), [-1n, 2n]);
assert.deepEqual(a.volume, [56n, 1n]);
assert.equal(inside(point([3, 4, 0]), a), false);
assert.equal(inside(point([1, 4, 0]), a), true);
assert.equal(inside(point([5, 4, 0]), a), true);
assert.equal(inside(point([3, 1, 0]), a), true);
assert.throws(() => operand(fork.replace('CLOSE CAP', 'CLOSE')), /edge/);
assert.throws(() => intersect(a, a), /coplanar/);
// The X ray from the middle hits the diagonal shared by two wall triangles.
assert.equal(inside(point([3, 3, 0]), a), false);
assert.throws(() => inside(point([0, 4, 0]), a), /boundary/);
const xy = [
  [0, 0, 0],
  [4, 0, 0],
  [0, 4, 0],
].map(point);
const yz = [
  [1, 0, -1],
  [1, 1, 2],
  [1, 4, -1],
].map(point);
assert.deepEqual(crossing(xy, yz), [
  [3n, 1n, 0n, 3n],
  [1n, 3n, 0n, 1n],
]);
// The endpoints coincide in Float32, but the boxes do not. Include an
// exact tangent ray and a negative direction starting outside the box.
const tiny = 2 ** -31;
const patch = (x) =>
  [
    [x, 0, 0],
    [x, 1, 0],
    [x, 0, 1],
  ].map(point);
const treeA = tree([patch(1), patch(1 + tiny)]);
const treeB = tree([patch(1 + tiny)]);
assert.deepEqual(pairs(treeA, treeB), [[1, 0]]);
// Two extreme triangles share a leaf whose bounds straddle the other
// tree. Reject them before attempting all pairs in the two leaves.
const broad = tree([patch(-2), patch(2)]);
const filtered = {};
assert.deepEqual(pairs(treeA, broad, filtered), []);
assert.equal(filtered.pairTests, 0);
assert.deepEqual(rayCandidates(treeA, point([1 + tiny, 1, 0]), [0n, 0n, 1n]), [1]);
assert.deepEqual(rayCandidates(treeA, point([2, 0, 0]), [-1n, 0n, 0n]), [0, 1]);
assert.deepEqual(rayCandidates(treeA, point([0, 2, 0]), [1n, 0n, 0n]), []);
const index = tree(a.triangles);
for (let x = -1; x <= 7; x++)
  for (let y = -1; y <= 7; y++)
    for (const z of [-1.25, 0, 0.75]) {
      const p = point([x + 0.125, y + 0.125, z]);
      assert.equal(inside(p, a, index), inside(p, a));
    }
const scenarios = [
  ...examples.map(([id, , source, expected, genera]) => [id, source, expected, genera]),
  ['one bar', at(0.5).replaceAll('y 2 }', 'y 1 }'), [12]],
  ['outside', at(7), []],
  ['inside gap', at(3).replaceAll('x -2', 'x 2.5').replaceAll('x 7', 'x 3.5'), []],
  [
    'contained',
    at(3)
      .replaceAll('x -2', 'x .5')
      .replaceAll('x 7', 'x 1.5')
      .replace('z -2', 'z -.5')
      .replace('z 5', 'z 1'),
    [2],
  ],
];
for (const [name, source, volumes, genera = volumes.map(() => 0)] of scenarios) {
  const b = operand(source);
  const stats = {};
  const plan = partition(a, b, { stats });
  const r = plan.select('intersect');
  assert.deepEqual(
    r.parts.map((p) => p.genus),
    genera,
    name,
  );
  assert.deepEqual(
    r.parts.map((p) => p.euler),
    genera.map((g) => 2 - 2 * g),
    name,
  );
  if (genera.some(Boolean)) {
    assert.equal(b.genus, 2);
    assert.deepEqual(b.volume, [80n, 1n]);
    const damaged = structuredClone(r);
    damaged.parts.at(-1).genus = 0;
    assert.throws(() => auditBuffers(damaged), /Euler/);
  }
  // Two disjoint tori have total Euler characteristic zero too. Treating
  // them as one surface would incorrectly report a single torus.
  if (name === 'frames')
    assert.throws(() => auditSurface(r.vertices, r.faces), /disconnected shell/);
  if (name === 'mixed') {
    const [left, right] = r.parts;
    const i = left.skin[0][0];
    const j = right.skin[0][0];
    const touching = r.faces.map((t) => t.map((v) => (v === j ? i : v)));
    assert.throws(() => auditComponents(r.vertices, touching), /components share a vertex/);
  }
  const exhaustive = partition(a, b, { indexed: false });
  const reference = exhaustive.select('intersect');
  assert.deepEqual(r, reference, name);
  assert(stats.pairTests <= stats.allPairs && stats.rayTests < stats.allRayTriangles);
  if (name === 'fork-cut') {
    assert(stats.pairTests < stats.allPairs);
    console.log('Fork pruning', stats);
  }
  assert.deepEqual(
    r.parts.map((p) => p.volume),
    volumes.map((v) => [BigInt(v), 1n]),
    name,
  );
  assert.deepEqual(r.volume, [BigInt(volumes.reduce((x, y) => x + y, 0)), 1n]);
  const swappedPlan = partition(b, a);
  const swapped = swappedPlan.select('intersect');
  assert.deepEqual(
    swapped.parts.map((p) => p.genus),
    genera,
  );
  const keys = (m) => m.vertices.map((p) => p.join()).sort();
  assert.deepEqual(keys(swapped), keys(r));
  assert.deepEqual(swapped.volume, r.volume);
  const rays = stats.rays;
  const union = plan.select('union');
  assert.deepEqual(union, exhaustive.select('union'));
  assert.deepEqual(union.seams, r.seams);
  assert.deepEqual(union.volume, swappedPlan.select('union').volume);
  assert.deepEqual(addFraction(union.volume, r.volume), addFraction(a.volume, b.volume));
  const difference = plan.select('difference');
  if (name === 'contained') {
    assert.deepEqual(difference.volume, [54n, 1n]);
    assert.deepEqual(
      difference.parts.map((p) => [p.depth, p.parent, p.volume]),
      [
        [0, null, [56n, 1n]],
        [1, 0, [-2n, 1n]],
      ],
    );
    assert.deepEqual(difference.solids, [{ outer: 0, cavities: [1], volume: [54n, 1n] }]);
    assert.deepEqual(swappedPlan.select('difference').faces, []);
  }
  assert.deepEqual(difference, exhaustive.select('difference'));
  assert.deepEqual(difference.seams, r.seams);
  assert.deepEqual(addFraction(difference.volume, r.volume), a.volume);
  assert.deepEqual(addFraction(swappedPlan.select('difference').volume, r.volume), b.volume);
  if (name === 'aligned') {
    assert.equal(r.faces.length, 156);
    assert.deepEqual(union.volume, [120n, 1n]);
    assert.deepEqual(difference.volume, [40n, 1n]);
    assert.equal(difference.parts.length, 5);
  }
  for (const selected of [union, difference]) {
    const buffers = output(selected);
    const expanded = adapt(buffers);
    const parts = auditComponents(expanded.vertices.map(point), expanded.faces);
    assert.deepEqual(
      parts.map((p) => [p.genus, p.depth, p.parent]),
      selected.parts.map((p) => [p.genus, p.depth, p.parent]),
    );
    for (const [i, origin] of selected.origins.entries()) {
      const reversed = selected === difference && origin.input === 1;
      assert.equal(!!origin.reversed, reversed);
      const source = selected.inputs[origin.input].triangles[origin.triangle];
      const triangle = selected.faces[i].map((j) => selected.vertices[j]);
      const n = normal(...triangle);
      assert.equal(dot(n, normal(...source)) < 0n, reversed);
      if (reversed) {
        const axis = n.map((v) => Number(v));
        for (let offset = 9 * i; offset < 9 * (i + 1); offset += 3)
          assert(dot(axis, [...buffers.normals.slice(offset, offset + 3)]) > 0);
      }
    }
    const { issues } = await validator.validateBytes(exportGLB(buffers));
    assert.equal(issues.numWarnings + issues.numErrors, 0, JSON.stringify(issues.messages));
  }
  assert.equal(stats.rays, rays);
  assert.deepEqual(r, plan.select('intersect'));
  assert.deepEqual(r, intersect(a, b));
  if (r.faces.length) {
    assert(r.rounded.ok && r.rounded.relativeError < 1e-6);
    const buffers = output(r);
    const expanded = adapt(buffers);
    assert.equal(expanded.vertices.length, r.vertices.length);
    const decoded = expanded.vertices.map(point);
    assert.deepEqual(
      auditComponents(decoded, expanded.faces).map((p) => p.genus),
      genera,
    );
    for (const part of r.parts) {
      const skin = part.skin.map((t) => expanded.faces[r.faces.indexOf(t)]);
      const { volume } = auditShell(decoded, skin, false, part.genus);
      if (name === 'fork-cut') assert.deepEqual(volume, part.volume);
      assert(Math.abs(number(volume) - number(part.volume)) < 1e-6);
    }
    const bytes = exportGLB(buffers);
    const { issues } = await validator.validateBytes(bytes);
    assert.equal(issues.numWarnings + issues.numErrors, 0, JSON.stringify(issues.messages));
  }
  if (name === 'fork-cut') {
    assert.deepEqual([r.parts.length, r.loops], [2, 4]);
    assert.deepEqual(
      r.parts.map((p) => p.bounds),
      [
        [
          [0, 3, -1],
          [2, 5, 1],
        ],
        [
          [4, 3, -1],
          [6, 5, 1],
        ],
      ],
    );
    for (const [i, t] of r.faces.entries()) {
      const pts = t.map((j) => r.vertices[j]);
      const [x, y, z] = cartesian(pts[0]);
      const n = normal(...pts);
      const outward = [x - (x < 3 ? 1 : 5), y - 4, z];
      assert(
        dot(
          n,
          outward.map((v) => BigInt(Math.sign(v))),
        ) > 0n,
      );
      assert.equal(r.origins[i].input, n[1] ? 1 : 0);
    }
  }
  console.log(
    name,
    r.parts.length,
    'parts',
    number(r.volume),
    'volume',
    r.seams.length,
    'cuts',
    r.faces.length,
    'triangles',
  );
}
