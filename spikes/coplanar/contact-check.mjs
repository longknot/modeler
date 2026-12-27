import assert from 'node:assert/strict';
import validator from 'gltf-validator';
import { exportGLB } from '../../src/index.ts';
import { addFraction } from '../face-subdivision/sum.mjs';
import { point } from '../folded-seam/fold.mjs';
import { fork } from '../nonconvex-intersection/cases.mjs';
import {
  asOperand,
  centroid,
  operand,
  orient,
  output,
} from '../nonconvex-intersection/intersect.mjs';
import { block } from '../nonconvex-intersection/nested.mjs';
import { partition } from './boolean.mjs';
import { examples, plate, wedgeSource } from './cases.mjs';

const a = operand(plate);
const empty = [0n, 1n];
const ops = ['intersect', 'union', 'difference', 'xor'];
const subtract = (a, [n, d]) => addFraction(a, [-n, d]);
const shear = (m) =>
  orient(
    m.vertices.map(([x, y, z, w]) => [x + z, y + x + z, z + y, w]),
    m.faces,
  );
function tetra(coords) {
  return orient(
    coords.map((p) => (p.length === 4 ? p : point(p))),
    [
      [0, 1, 2],
      [0, 2, 3],
      [0, 3, 1],
      [1, 3, 2],
    ],
  );
}
function check(plan, expected) {
  for (const [i, op] of ops.entries()) {
    if (typeof expected[i] === 'string') {
      assert.throws(() => plan.select(op), new RegExp(`non-manifold ${expected[i]} contact`), op);
      continue;
    }
    const result = plan.select(op);
    assert.deepEqual(result.volume, expected[i], op);
    assert.equal(result.faces.length === 0, !result.volume[0]);
    assert.deepEqual(result, plan.select(op));
  }
}
function touch(b, kind, internal = false) {
  const left = internal ? [b.volume, a.volume, kind, kind] : [empty, kind, a.volume, kind];
  const right = internal ? [b.volume, a.volume, empty, kind] : [empty, kind, b.volume, kind];
  const plan = partition(a, b);
  assert(plan.contacts[kind].length > 0);
  check(plan, left);
  check(partition(b, a), right);
  const brute = partition(a, b, { indexed: false });
  assert.deepEqual(brute.contacts, plan.contacts);
  check(brute, left);
  const tilted = partition(shear(a), shear(b));
  check(tilted, left);
}
const box = (x, y, z) => operand(block(x, y, z, 2, 2, 2));
touch(box(2, 2, 2), 'point');
touch(box(2, 2, 0), 'edge');
touch(box(2, -1, 2), 'edge');
const cap = a.triangles.find((t) => t.every((p) => p[2] === 2n * p[3]));
for (const z of [1, 3]) {
  const internal = z === 1;
  for (const apex of [[0, 0, 2], centroid(cap), [0, 2, 2]])
    touch(tetra([apex, [-1, -1, z], [1, -1, z], [0, 1, z]]), 'point', internal);
  touch(
    tetra([
      [-1, 0, 2],
      [1, 0, 2],
      [0, -1, z],
      [0, 1, z],
    ]),
    'edge',
    internal,
  );
}
console.log('External and internal point and edge tangencies passed');

// A real cut on the left arm and a tangent edge on the right arm.
const u = operand(fork);
const wedge = operand(wedgeSource);
const common = [10n, 3n];
for (const indexed of [true, false]) {
  const plan = partition(u, wedge, { indexed });
  check(plan, [common, 'edge', subtract(u.volume, common), 'edge']);
  check(partition(wedge, u, { indexed }), [common, 'edge', subtract(wedge.volume, common), 'edge']);
  for (const op of ['intersect', 'difference']) {
    const r = plan.select(op);
    assert.equal(r.loops, 1);
    const { issues } = await validator.validateBytes(exportGLB(output(r)));
    assert.equal(issues.numErrors + issues.numWarnings, 0);
  }
}
console.log('Mixed transverse cut and edge touch passed');

// The fork occupies three quadrants around the re-entrant corner.
// Approach that same edge from the notch and from inside the material.
for (const internal of [false, true]) {
  const x = internal ? 0.5 : 2.5;
  const prism = operand(`startshape TOOL
rule TOOL {
  MOVETO {z -.5}
  LINETO(TRIANGLE) {z 1}
}
rule TRIANGLE {
  VERTEX {x 2 y 2}
  VERTEX {x ${x} y 3}
  VERTEX {x 3 y ${x}}
  CLOSE CAP
}`);
  const plan = partition(u, prism);
  assert(plan.contacts.edge.length > 0);
  check(
    plan,
    internal ? [prism.volume, u.volume, 'edge', 'edge'] : [empty, 'edge', u.volume, 'edge'],
  );
  check(
    partition(prism, u),
    internal ? [prism.volume, u.volume, empty, 'edge'] : [empty, 'edge', prism.volume, 'edge'],
  );
}
console.log('Re-entrant corner contacts passed');

const tip = tetra([
  [4, 4, 0],
  [1, 3, -0.5],
  [1, 5, -0.5],
  [1, 4, 0.5],
]);
const clipped = [19n, 27n];
check(partition(u, tip), [clipped, 'point', subtract(u.volume, clipped), 'edge']);
check(partition(tip, u), [clipped, 'point', subtract(tip.volume, clipped), 'edge']);

// Same edge on the top face, but the other two vertices now straddle it.
const straddling = tetra([
  [-1, 0, 2],
  [1, 0, 2],
  [0, 1, 1],
  [0, 1, 3],
]);
const crossing = partition(a, straddling);
assert.equal(crossing.contacts.edge.length, 0);
check(crossing, [[1n, 3n], [97n, 3n], [95n, 3n], 'edge']);

// A contact segment passes through a cap triangle's centroid.
const c = centroid(cap);
const end = (dx) => [c[0] + dx, c[1], c[2], c[3]];
touch(tetra([end(-1n), end(1n), [0, -1, 3], [0, 1, 3]]), 'edge');

// A cavity's outward normals point into its empty interior. Merely
// comparing enclosing bounds would mistake the void for filled material.
const cavity = operand(block(-1, -1, 0.5, 2, 2, 1));
const hollow = asOperand(partition(a, cavity).select('difference'));
for (const z of [1, 1.75]) {
  const internal = z > 1.5;
  for (const [kind, tool] of [
    [
      'point',
      tetra([
        [0, 0, 1.5],
        [-0.5, -0.5, z],
        [0.5, -0.5, z],
        [0, 0.5, z],
      ]),
    ],
    [
      'edge',
      tetra([
        [-0.5, 0, 1.5],
        [0.5, 0, 1.5],
        [0, -0.5, z],
        [0, 0.5, z],
      ]),
    ],
  ]) {
    check(
      partition(hollow, tool),
      internal ? [tool.volume, hollow.volume, kind, kind] : [empty, kind, hollow.volume, kind],
    );
    check(
      partition(tool, hollow),
      internal ? [tool.volume, hollow.volume, empty, kind] : [empty, kind, tool.volume, kind],
    );
  }
}
console.log('Point and edge contacts on both sides of a cavity passed');

const overlap = operand(examples.find(([id]) => id === 'overlap')[2]);
check(partition(a, overlap), [[15n, 1n], [49n, 1n], [17n, 1n], 'edge']);

// Closed bounds alone do not prove contact, and positive area is a weld.
for (const gap of [1 / 1024, 0, -1 / 1024]) {
  const plan = partition(a, box(2 + gap, 2 + gap, 0));
  if (gap === 0) assert.throws(() => plan.select('union'), /non-manifold edge contact/);
  else {
    assert.equal(plan.select('union').parts.length, gap > 0 ? 2 : 1);
    assert.deepEqual(plan.select('intersect').volume, gap > 0 ? empty : [1n, 524288n]);
  }
}
check(partition(a, box(2, 0, 0)), [empty, [40n, 1n], a.volume, [40n, 1n]]);
console.log('XOR, near gaps, slight overlaps and shared face passed');

// Sweep both ends of all twelve edges and all eight corners. Distinguish
// actual contact from an overlap in the projected bounding boxes.
const counts = { point: 0, edge: 0 };
for (let x = -4; x <= 2; x++)
  for (let y = -4; y <= 2; y++)
    for (let z = -2; z <= 2; z++) {
      const axes = [x === -4 || x === 2, y === -4 || y === 2, z === -2 || z === 2].filter(
        Boolean,
      ).length;
      if (axes < 2) continue;
      const kind = axes === 2 ? 'edge' : 'point';
      const b = box(x, y, z);
      const plan = partition(a, b);
      check(plan, [empty, kind, a.volume, kind]);
      check(partition(b, a), [empty, kind, b.volume, kind]);
      counts[kind]++;
    }
assert.deepEqual(counts, { point: 8, edge: 52 });
console.log('52 edge placements and 8 corners passed in both orders');
