import assert from 'node:assert/strict';
import { box } from './cases.mjs';
import { advance, intersect, measure, solid } from './intersect.mjs';
import { polyhedra, prism, pyramid, ring } from './polyhedra.mjs';
import { checkPair, corners, verify } from './verify.mjs';

const last = (r) => r.steps.at(-1);
function same(a, b) {
  assert.deepEqual(a.vertices, b.vertices);
  assert.deepEqual(a.faces, b.faces);
  assert.deepEqual(a.volume, b.volume);
}
const rows = [];
for (const spec of polyhedra) {
  const s = checkPair(spec);
  const run = intersect(spec);
  assert(measure(s).ok);
  const raw = intersect(spec, { merge: false });
  for (const [i, t] of raw.steps.entries()) {
    assert.deepEqual(t.volume, run.steps[i].volume);
    assert(t.faces.length >= run.steps[i].faces.length);
  }
  // A different vertex numbering, order of faces and winding must
  // describe the same input and give the same canonical output.
  const reindex = (x) => ({
    vertices: [...x.vertices].reverse(),
    faces: [...x.faces].reverse().map((t, i) => {
      const ids = t.map((v) => x.vertices.length - 1 - v);
      return i % 2 ? ids : ids.reverse();
    }),
  });
  same(s, last(intersect({ a: reindex(spec.a), b: reindex(spec.b) })));
  rows.push({
    case: spec.name,
    planes: run.b.planes.length,
    vertices: s.vertices.length,
    triangles: s.faces.length,
    raw: last(raw).faces.length,
    volume: s.volume.join('/'),
  });
}
console.table(rows);
assert.deepEqual(last(intersect(polyhedra[2])).volume, [448n, 3n]);
assert.equal(last(intersect(polyhedra[1])).vertices.length, 6);
assert.equal(last(intersect(polyhedra[3])).vertices.length, 24);
assert.deepEqual(last(intersect(polyhedra[3])).volume, [404n, 3n]);
// Independent dyadic shears keep every polygon exactly planar.
let seed = 373;
function rand(n) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed * n) / 4294967296);
}
function shear(input) {
  const dx = rand(7) - 3;
  const dy = rand(7) - 3;
  const dz = rand(7) - 3;
  const u = (rand(9) - 4) / 8;
  const v = (rand(9) - 4) / 8;
  const w = (rand(9) - 4) / 8;
  return {
    ...input,
    vertices: input.vertices.map(([x, y, z]) => {
      const a = x + z * u;
      const b = y + a * v;
      return [a + dx, b + dy, z + b * w + dz];
    }),
  };
}
let empty = 0;
for (let i = 0; i < 24; i++) {
  const a = shear(prism(ring(3 + rand(6)), -2, 2));
  const b = shear(pyramid(ring(3 + rand(6)), -3, [1, -1, 4]));
  const r = checkPair({ a, b });
  if (!r.faces.length) empty++;
  else assert(measure(r).ok);
}
console.log('24 sheared pairs passed,', empty, 'empty.');

const base = [
  [-2, -2],
  [2, -2],
  [2, 2],
  [-2, 2],
];
const cube = prism(base, -2, 2);
const triangles = {
  ...cube,
  faces: cube.faces.flatMap(([a, b, c, d]) => [
    [a, b, c],
    [c, d, a],
  ]),
};
assert.equal(solid(triangles).planes.length, 6);
assert.deepEqual(solid(triangles).volume, [64n, 1n]);
checkPair({ a: cube, b: triangles, expected: 64 });
checkPair({ a: cube, b: box([0, 0, 0], [2, 2, 2]), expected: 64 });
checkPair({ a: cube, b: box([4, 0, 0], [2, 2, 2]), expected: 0 });
checkPair({ a: polyhedra[1].a, b: box([0, 0, 0], [3, 2, 3], [2, 3, 1, 6]) });
const decimal = pyramid(
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ],
  -1,
  [0.1, -0.2, 2],
);
checkPair({ a: cube, b: decimal, expected: 4 });
checkPair({ a: decimal, b: box([1, 0, 1], [1, 1, 1]) });

const split = prism(
  [
    [-2, -2],
    [0, -2],
    [2, -2],
    [2, 2],
    [-2, 2],
  ],
  -2,
  2,
);
checkPair({ a: split, b: cube, expected: 64 });
assert.equal(solid(split).planes.length, 6);
assert.throws(() => solid({ ...cube, faces: cube.faces.slice(1) }), /edge/);
assert.throws(() => solid({ ...cube, faces: [...cube.faces, cube.faces[0]] }), /edge/);
assert.throws(() => solid({ ...cube, faces: [[0, 2, 1, 3], ...cube.faces.slice(1)] }), /convex/);
assert.throws(() => solid({ ...cube, faces: [[0, 1, 7, 3], ...cube.faces.slice(1)] }), /planar/);
assert.throws(() => solid({ ...cube, faces: [[0, 1, 1, 3], ...cube.faces.slice(1)] }), /repeat/);
assert.throws(() => solid({ ...cube, faces: [[0, 1, 12], ...cube.faces.slice(1)] }), /index/);
assert.throws(() => solid({ ...cube, vertices: [...cube.vertices, [0, 0, 0]] }), /unused/);
assert.throws(
  () => solid({ ...cube, vertices: [...cube.vertices, cube.vertices[0]] }),
  /duplicate/,
);
assert.throws(
  () => solid({ ...cube, vertices: [[Number.POSITIVE_INFINITY, 0, 0], ...cube.vertices.slice(1)] }),
  /finite/,
);
assert.throws(
  () =>
    solid(
      prism(
        [
          [0, 0],
          [2, 0],
          [1, 1],
          [2, 2],
          [0, 2],
        ],
        -1,
        1,
      ),
    ),
  /convex/,
);
assert.throws(() => intersect(polyhedra[0], { order: [0, 1, 2, 3, 4, 5] }), /order/);

// Exercise every order with a non-box cutter.
const { a, b, steps, sequence } = intersect(polyhedra[0]);
assert.equal(sequence.length, 5);
const oracle = corners([...a.planes, ...b.planes]);
let count = 0;
function permute(current, left) {
  if (!left.length) {
    same(current, steps.at(-1));
    verify(current, oracle);
    count++;
    return;
  }
  for (const i of left)
    permute(
      advance(current, b.planes[i]),
      left.filter((j) => j !== i),
    );
}
permute(a, sequence);
assert.equal(count, 120);
console.log(count, 'pyramid plane orders passed.');
const many = {
  a: prism(
    base.map((p) => p.map((x) => 3 * x)),
    -5,
    5,
  ),
  b: prism(ring(32), -3, 3),
};
const stress = intersect(many);
assert.equal(stress.sequence.length, 34);
assert.equal(last(stress).vertices.length, 64);
assert.equal(last(stress).faces.length, 124);
same(last(stress), last(intersect(many, { swap: true })));
same(last(stress), last(intersect(many, { order: stress.sequence.slice().reverse() })));
verify(last(stress), corners([...stress.a.planes, ...stress.b.planes]));
assert.deepEqual(last(stress).volume, stress.b.volume);
console.log('34 supporting planes, 64 corners and 124 triangles passed.');
