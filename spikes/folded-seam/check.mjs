import assert from 'node:assert/strict';
import { cases, moved } from './cases.mjs';
import { compareRounding, cutFold, verifyFloat, verifySeam } from './fold.mjs';
const rows = [];
for (const item of cases) {
  const result = cutFold(item);
  assert.deepEqual(result, cutFold(item));
  assert.equal(result.faces.flatMap((f) => f.triangles).length, item.triangles);
  assert.equal(result.float.ok, item.name !== 'Float32 collapse');
  const [a, b] = result.faces;
  assert.notEqual(a.axes, b.axes);
  assert.deepEqual(a.chain, b.chain.slice().reverse());
  const reverse = cutFold({ ...item, plane: item.plane.map((v) => -v) }, { reverseVisit: true });
  assert.deepEqual(reverse, result);
  rows.push({
    case: item.name,
    axes: `${a.axes} / ${b.axes}`,
    chain: a.chain.join('-'),
    triangles: item.triangles,
    float: result.float.ok ? 'pass' : result.float.issue,
  });
}
console.table(rows);
const initial = cutFold(cases[0]);
assert.deepEqual(initial.vertices[initial.hit], [-1n, -5n, 1n, 3n]);
assert.equal(initial.hitsComputed, 3);
assert.equal(compareRounding(initial).gap, 2 ** -25);
assert.equal(compareRounding(cutFold(cases[1])).gap, 0);
assert.deepEqual(initial.faces[0].chain, [0, initial.hit, 1]);
assert.deepEqual(
  initial.faces.map((f) => f.axes),
  ['XY', 'YZ'],
);
assert.equal(cutFold(cases[3]).hit, 0);
assert.deepEqual(
  cutFold(cases[4]).faces.map((f) => f.cut.slice().sort()),
  [
    [0, 1],
    [0, 1],
  ],
);
assert.deepEqual(
  cutFold(cases[5]).faces.map((f) => f.cut),
  [[], []],
);
assert.match(cutFold(cases.at(-1)).float.issue, /collapse/);
assert.throws(() => cutFold({ ...cases[1], plane: [0, 0, 1, 0] }), /coplanar/);
assert.throws(() => cutFold({ ...cases[1], plane: [0, 0, 0, 1] }), /normal/);
assert.throws(
  () => cutFold({ ...cases[1], points: cases[1].points.map((v, i) => (i === 2 ? [0, 1, 0] : v)) }),
  /degenerate/,
);

// Mutate the emitted soup only. A one-bit change must be visible to the audit.
const broken = structuredClone(initial);
const id = broken.faces[1].triangles.flat().indexOf(broken.hit);
const bits = new Uint32Array(broken.faces[1].positions.buffer);
bits[3 * id] ^= 1;
assert.throws(() => verifyFloat(broken), /bits/);
const flipped = structuredClone(initial);
for (const t of flipped.faces[1].triangles) t.reverse();
assert.throws(() => verifySeam(flipped), /winding|chain/);
flipped.faces[1].source.reverse();
assert.throws(() => verifySeam(flipped), /opposite/);

let accepted = 0;
const rejected = {};
for (const item of cases)
  for (let i = -48; i <= 48; i++) {
    const model = cutFold(moved(item, i / 4));
    if (model.float.ok) accepted++;
    else {
      assert.equal(item.name, 'Float32 collapse');
      const { issue } = model.float;
      rejected[issue] = (rejected[issue] ?? 0) + 1;
    }
  }
assert.equal(accepted, 657);
assert.deepEqual(rejected, {
  'Float32 vertex collapse': 12,
  'Float32 winding reversal or zero area': 10,
});
console.log('Slider positions', accepted, 'passed. Rejections at large coordinates', rejected);

let seed = 173;
const rand = (n) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed * n) / 4294967296);
};
let different = 0;
let mismatches = 0;
// Use an integer plane equation to get an exact non-dyadic fraction k/31
// along the same crease. Keep the dyadic k/32 trials as a control.
const pairs = new Set();
for (let i = 0; i < 500; i++) {
  const swap = rand(3);
  const points = cases[0].points.map((p) =>
    p.map((_, j) => p[(j + swap) % 3] + (rand(17) - 8) / 8),
  );
  const normal = [rand(9) - 4, 8, rand(9) - 4].map((_, j, a) => a[(j + swap) % 3]);
  const distance = (p) => normal.reduce((s, n, j) => s + n * p[j], 0);
  const d = distance(points[0]);
  const e = distance(points[1]);
  const k = 1 + rand(30);
  const spec = { points, plane: [...normal, d + (k * (e - d)) / 32] };
  const mesh = cutFold(spec);
  assert(mesh.float.ok, mesh.float.issue);
  assert.equal(mesh.faces[0].chain.length, 3);
  assert(compareRounding(mesh).match);
  const fraction = { points, plane: [...normal.map((x) => 31 * x), 31 * d + k * (e - d)] };
  const oblique = cutFold(fraction);
  assert(oblique.float.ok, oblique.float.issue);
  if (!compareRounding(oblique).match) mismatches++;
  assert.deepEqual(cutFold(fraction, { reverseVisit: true }), oblique);
  const [left, right] = mesh.faces.map((f) => f.axes);
  if (left !== right) different++;
  pairs.add(`${left}/${right}`);
  for (const [input, original] of [
    [spec, mesh],
    [fraction, oblique],
  ]) {
    const other = cutFold(input, { reverseVisit: true, reverseWinding: true });
    assert.deepEqual(original.vertices, other.vertices);
    assert.deepEqual(original.faces[0].chain, other.faces[0].chain.slice().reverse());
    assert(other.float.ok, other.float.issue);
  }
}
console.log('500 seeded folds passed in both windings.', different, 'used distinct axes.', [
  ...pairs,
]);
assert(mismatches > 0);
console.log(
  'Independent Float32 disagreements for the same folds: 0/500 at k/32,',
  mismatches,
  'of 500 at k/31.',
);
