import assert from 'node:assert/strict';
import validator from 'gltf-validator';
import { exportGLB } from '../../src/index.ts';
import { addFraction as add } from '../face-subdivision/sum.mjs';
import { dot, normal, point } from '../folded-seam/fold.mjs';
import { adapt } from '../mdg-intersection/adapter.mjs';
import { fork, examples as forks } from '../nonconvex-intersection/cases.mjs';
import {
  asOperand,
  auditComponents,
  operand,
  orient,
  output,
  partition as transverse,
} from '../nonconvex-intersection/intersect.mjs';
import { block } from '../nonconvex-intersection/nested.mjs';
import { number } from '../tetra-section/section.mjs';
import { partition } from './boolean.mjs';
import { alternate, cylinder, examples, plate } from './cases.mjs';
import './occupancy-check.mjs';

const a = operand(plate);
const ops = ['intersect', 'union', 'difference'];
const negate = ([n, d]) => [-n, d];
const subtract = (a, b) => add(a, negate(b));
async function verify(r) {
  if (!r.faces.length) {
    assert.deepEqual(r.volume, [0n, 1n]);
    assert.deepEqual(r.vertices, []);
    assert.deepEqual(r.parts, []);
    return;
  }
  assert(r.rounded.ok && r.rounded.relativeError < 1e-6);
  for (const [i, t] of r.faces.entries()) {
    const { input, triangle, reversed } = r.origins[i];
    const n = normal(...t.map((j) => r.vertices[j]));
    const original = r.inputs[input].triangles[triangle];
    assert.equal(dot(n, normal(...original)) < 0n, !!reversed);
  }
  const mesh = output(r);
  const expanded = adapt(mesh);
  const parts = auditComponents(expanded.vertices.map(point), expanded.faces);
  assert.deepEqual(
    parts.map((p) => [p.depth, p.genus]),
    r.parts.map((p) => [p.depth, p.genus]),
  );
  const { issues } = await validator.validateBytes(exportGLB(mesh));
  assert.equal(issues.numErrors + issues.numWarnings, 0, JSON.stringify(issues.messages));
}
function shear(m) {
  return orient(
    m.vertices.map(([x, y, z, w]) => [x, y, z + x + 2n * y, w]),
    m.faces,
  );
}
for (const [id, , source, amount] of examples) {
  const b = operand(source);
  const plan = partition(a, b);
  const exhaustive = partition(a, b, { indexed: false });
  const reversed = partition(b, a);
  const tilted = partition(shear(a), shear(b));
  const common = amount === undefined ? b.volume : [BigInt(amount), 1n];
  if (amount === undefined) {
    const area = 12 * 0.875 ** 2 * Math.sin(Math.PI / 12);
    assert(Math.abs(number(common) - area * (id === 'blind' ? 1.25 : 2)) < 1e-12);
  }
  const volumes = {
    intersect: common,
    union: subtract(add(a.volume, b.volume), common),
    difference: subtract(a.volume, common),
  };
  assert(plan.stats.sharedCells > 0);
  assert.equal(plan.stats.opposedCells > 0, ['adjacent', 'attached'].includes(id));
  assert.deepEqual(plan.stats, exhaustive.stats);
  const sizes = [];
  for (const op of ops) {
    const r = plan.select(op);
    assert.deepEqual(r.volume, volumes[op], `${id} ${op}`);
    assert.deepEqual(r, exhaustive.select(op));
    assert.deepEqual(r, plan.select(op));
    assert.deepEqual(tilted.select(op).volume, r.volume);
    assert.deepEqual(
      reversed.select(op).volume,
      op === 'difference' ? subtract(b.volume, common) : r.volume,
    );
    if (id === 'same' || id === 'flipped') {
      assert(r.origins.every((o) => o.input === 0));
      if (op === 'union') assert.equal(r.faces.length, id === 'same' ? 12 : 16);
    }
    if (id === 'adjacent' && op === 'union') {
      assert(!r.faces.some((t) => t.every((i) => r.vertices[i][0] === 2n * r.vertices[i][3])));
    }
    if (op === 'difference' && amount === undefined) {
      assert.deepEqual(
        r.parts.map((p) => p.genus),
        [id === 'blind' ? 0 : 1],
      );
      assert.equal(r.loops, id === 'blind' ? 1 : 2);
      assert(r.origins.some((o) => o.reversed));
    }
    await verify(r);
    sizes.push(r.faces.length);
  }
  if (id === 'overlap') {
    // XOR at a transverse crossing would join two shells along an edge.
    assert.throws(() => plan.select('xor'), /branching seam|non-manifold/);
  } else {
    const xor = plan.select('xor');
    assert.deepEqual(xor.volume, subtract(volumes.union, common));
    await verify(xor);
  }
  console.log(id, plan.stats.planes, 'planes', sizes, 'triangles');
}

// The same selector also works on ordinary cuts and a nested result.
const left = operand(fork);
const right = operand(forks[0][2]);
for (const op of ops) {
  const before = transverse(left, right).select(op);
  const after = partition(left, right).select(op);
  assert.deepEqual(after.volume, before.volume);
  assert.deepEqual(exportGLB(output(after)), exportGLB(output(before)));
}
const cavity = operand(block(-1, -1, 0.5, 2, 2, 1));
const hollow = asOperand(partition(a, cavity).select('difference'));
assert.deepEqual(partition(hollow, hollow).select('union').volume, [28n, 1n]);
assert.deepEqual(partition(hollow, hollow).select('difference').faces, []);

const cube = block(0, 0, 0, 2, 2, 2);
for (const source of [cube, alternate(cube)]) {
  const match = partition(operand(cube), operand(source));
  assert.deepEqual(
    ops.map((op) => match.select(op).volume),
    [
      [8n, 1n],
      [8n, 1n],
      [0n, 1n],
    ],
  );
}
for (const detached of [block(4, 4, 0, 2, 2, 2), block(0, 0, 2 + 1 / 1024, 2, 2, 2)]) {
  const pair = partition(a, operand(detached));
  assert.equal(pair.stats.sharedCells, 0);
  assert.equal(pair.select('union').parts.length, 2);
  assert.deepEqual(pair.select('intersect').faces, []);
}
assert.throws(
  () => partition(a, operand(block(2, 0, 2, 2, 2, 2))).select('union'),
  /touching loop|non-manifold/,
);

// A second flush cut on a non-convex result. Use dyadic coordinates
// so the two polygonal profiles stay exactly aligned. Area = 3r².
function tool(r, depth) {
  const rim = [
    [1, 0],
    [0.75, 0.75],
    [0, 1],
    [-0.75, 0.75],
    [-1, 0],
    [-0.75, -0.75],
    [0, -1],
    [0.75, -0.75],
  ]
    .map(([x, y]) => `VERTEX {x ${r * x} y ${r * y}}`)
    .join('\n');
  return operand(cylinder(depth, rim));
}
const drill = tool(7 / 8, 2);
const bored = asOperand(partition(a, drill).select('difference'));
const replay = partition(bored, drill);
assert.deepEqual(replay.select('difference').volume, bored.volume);
assert.deepEqual(replay.select('union').volume, a.volume);
assert.deepEqual(replay.select('intersect').faces, []);
const step = partition(bored, tool(9 / 8, 1.25));
for (const [op, volume, genus] of [
  ['intersect', [15n, 8n], 1],
  // Only 3/4 of the original drill depth remains empty in the union.
  ['union', [7751n, 256n], 0],
  ['difference', [817n, 32n], 1],
]) {
  const r = step.select(op);
  assert.deepEqual(r.volume, volume);
  assert.deepEqual(
    r.parts.map((p) => p.genus),
    [genus],
  );
  assert.equal(r.loops, 2);
  await verify(r);
}
console.log('Repeated drill and octagonal counterbore passed');

// Exhaust integer placements including aligned caps, faces and partial coverage.
let cases = 0;
for (const x of [-3, -2, -1, 0, 1, 2])
  for (const y of [-3, -2, -1, 0, 1])
    for (const z of [-1, 0, 1, 2]) {
      if (x === 2 && z === 2) continue; // edge-only contact
      const overlap =
        (Math.min(2, x + 2) - Math.max(-2, x)) *
        (Math.min(2, y + 2) - Math.max(-2, y)) *
        (Math.min(2, z + 2) - Math.max(0, z));
      const p = partition(a, operand(block(x, y, z, 2, 2, 2)));
      for (const [op, v] of [
        ['intersect', overlap],
        ['union', 40 - overlap],
        ['difference', 32 - overlap],
      ])
        assert.deepEqual(p.select(op).volume, [BigInt(v), 1n]);
      cases++;
    }
console.log(cases, 'box placements passed');
