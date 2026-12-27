import assert from 'node:assert/strict';
import validator from 'gltf-validator';
import { exportGLB } from '../../src/index.ts';
import { point } from '../folded-seam/fold.mjs';
import { adapt } from '../mdg-intersection/adapter.mjs';
import { examples, fork } from './cases.mjs';
import {
  asOperand,
  auditComponents,
  inside,
  intersect,
  operand,
  orient,
  output,
  partition,
} from './intersect.mjs';
import { block, nestedCases } from './nested.mjs';

const stages = nestedCases();
assert.deepEqual(stages, nestedCases(false));
const history = [216n, -64n, 8n, -1n];
for (const [i, { id, full, half }] of stages.entries()) {
  const volumes = history.slice(0, i + 2);
  const total = volumes.reduce((a, b) => a + b);
  assert.deepEqual(
    full.parts.map((p) => p.volume),
    volumes.map((n) => [n, 1n]),
  );
  assert.deepEqual(
    full.parts.map((p) => p.parent),
    volumes.map((_, j) => (j ? j - 1 : null)),
  );
  assert.deepEqual(
    full.parts.map((p) => p.depth),
    volumes.map((_, j) => j),
  );
  assert.deepEqual(full.volume, [total, 1n]);
  assert.equal(full.seams.length, 0);
  assert.equal(half.loops, volumes.length);
  assert.equal(half.volume[0] * 2n, total * half.volume[1]);
  assert(half.parts.every((p) => p.depth === 0 && p.genus === 0));
  assert.equal(half.solids.length, full.solids.length);
  const mesh = asOperand(full);
  assert.equal(mesh.vertices, full.vertices);
  assert.equal(mesh.buffers.materials.length, volumes.length);
  for (const [j, x] of [2.5, 1.5, 0.75, 0.25].entries()) {
    assert.equal(inside(point([x, 0, 0]), mesh), Math.min(j, volumes.length - 1) % 2 === 0);
  }
  for (const result of [full, half]) {
    assert.deepEqual(result.rounded.volume, result.volume);
    const buffers = output(result);
    const { vertices, faces } = adapt(buffers);
    const decoded = auditComponents(vertices.map(point), faces);
    const signature = (p) => [p.depth, p.parent, p.genus, p.volume];
    assert.deepEqual(decoded.map(signature), result.parts.map(signature));
    const { issues } = await validator.validateBytes(exportGLB(buffers));
    assert.equal(issues.numErrors + issues.numWarnings, 0, JSON.stringify(issues.messages));
  }
  console.log(id, full.parts.length, 'shells', full.solids.length, 'solids', total, 'units cubed');
}
// Recut a previously subdivided mesh with non-dyadic seam coordinates.
const { full: nested, half } = stages.at(-1);
assert(half.vertices.some(([, , , w]) => (w & (w - 1n)) !== 0n));
const quarter = partition(asOperand(half), operand(block(0, -8, -7, 7, 18, 16)));
for (const op of ['intersect', 'difference']) {
  const piece = quarter.select(op);
  assert.deepEqual(piece.volume, [159n, 4n]);
  assert.deepEqual(
    piece.solids.map((s) => s.volume),
    [
      [38n, 1n],
      [7n, 4n],
    ],
  );
}
assert.deepEqual(nested.solids, [
  { outer: 0, cavities: [1], volume: [152n, 1n] },
  { outer: 2, cavities: [3], volume: [7n, 1n] },
]);
// Cutting out a hollow operand leaves its interior behind as a separate solid.
const large = operand(block(-3, -3, -3, 6, 6, 6));
const middle = operand(block(-2, -2, -2, 4, 4, 4));
const small = operand(block(-1, -1, -1, 2, 2, 2));
const hollowCutter = asOperand(partition(middle, small).select('difference'));
const island = partition(large, hollowCutter).select('difference');
assert.deepEqual(island.solids, stages[1].full.solids);
assert.deepEqual(island.volume, [160n, 1n]);
// Orientation may be recovered on input. A wrongly oriented result must fail.
const inverted = nested.faces.map((t) => t.slice().reverse());
assert.throws(() => auditComponents(nested.vertices, inverted), /nonpositive volume/);
const scrambled = inverted.reverse().map((t, i) => (i % 3 ? t : t.slice().reverse()));
const restored = orient(nested.vertices, scrambled);
assert.deepEqual(restored.solids, nested.solids);
assert.deepEqual(restored.volume, nested.volume);

const a = operand(fork);
const left = operand(block(0.5, 3, -0.5, 1, 2, 1));
const right = operand(block(4.5, 3, -0.5, 1, 2, 1));
const cutters = asOperand(partition(left, right).select('union'));
const pair = partition(a, cutters).select('difference');
assert.deepEqual(pair.solids, [{ outer: 0, cavities: [1, 2], volume: [52n, 1n] }]);
const one = partition(a, left).select('difference');
const two = partition(asOperand(one), right).select('difference');
assert.deepEqual(two.solids, pair.solids);
assert.deepEqual(two.volume, pair.volume);
// A point inside the fork's bounds can be outside the actual solid.
const gap = operand(block(2.5, 3, -0.5, 1, 2, 1));
const free = partition(a, gap).select('union');
assert.deepEqual(
  free.parts.map((p) => p.depth),
  [0, 0],
);
const empty = asOperand(intersect(a, gap));
assert.deepEqual(intersect(empty, a).volume, [0n, 1n]);
assert.deepEqual(partition(a, empty).select('union').volume, a.volume);

// A second cavity fits in a through-hole of the first cavity. Its bounds
// are nested but both voids have the same direct parent.
const enclosure = operand(block(-3, 0, -3, 11, 4, 7));
const frame = operand(examples.find(([name]) => name === 'double')[2]);
const gapBox = operand(block(0.75, 1.875, 0, 0.5, 0.5, 0.5));
const frameVoid = partition(enclosure, frame).select('difference');
assert.deepEqual(
  frameVoid.parts.map((p) => [p.depth, p.genus, p.volume]),
  [
    [0, 0, [308n, 1n]],
    [1, 2, [-80n, 1n]],
  ],
);
const siblings = partition(asOperand(frameVoid), gapBox).select('difference');
assert.deepEqual(siblings.solids, [{ outer: 0, cavities: [1, 2], volume: [1823n, 8n] }]);
assert.deepEqual(
  siblings.parts.map((p) => p.parent),
  [null, 0, 0],
);

// Distinct IDs do not make a contact or crossing a valid pair of shells.
function combine(a, b) {
  return orient(
    [...a.vertices, ...b.vertices],
    [...a.faces, ...b.faces.map((t) => t.map((i) => i + a.vertices.length))],
  );
}
for (const shift of [
  [0.25, 0.25, 0.25],
  [1, 0, 0],
  [1, 2, 1],
  [0, 0, 0],
]) {
  const [x, y, z] = shift;
  const b = operand(block(0.5 + x, 3 + y, -0.5 + z, 1, 2, 1));
  assert.throws(() => combine(left, b), /shells touch or intersect/);
}
assert.deepEqual(combine(a, left).solids, one.solids);
console.log(
  'Nested orientation, composition, siblings, empty results and contact rejection passed',
);
