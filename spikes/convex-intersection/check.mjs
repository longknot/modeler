import assert from 'node:assert/strict';
import { dot } from '../folded-seam/fold.mjs';
import { box, cases } from './cases.mjs';
import { advance, intersect, measure, solid } from './intersect.mjs';
import { checkPair, corners, verify } from './verify.mjs';

const order = [0, 1, 2, 3, 4, 5];
const last = (run) => run.steps.at(-1);
assert.equal(last(intersect(cases[0], { merge: false })).faces.length, 88);
assert.equal(last(intersect(cases[0])).faces.length, 20);
assert.throws(() => solid(box([0, 0, 0], [1, 1, 1], [0, 0, 0, 2 ** 30])), /range/);
const rows = [];
for (const spec of cases) {
  const result = checkPair(spec);
  for (const opts of [{}, { order: [...order].reverse() }, { swap: true }]) {
    const raw = intersect(spec, { ...opts, merge: false });
    const clean = intersect(spec, opts);
    for (const [i, s] of raw.steps.entries()) {
      const patch = clean.steps[i];
      assert.deepEqual(s.volume, patch.volume);
      assert(s.faces.length >= patch.faces.length);
      assert.equal(new Set(s.faces.flat()).size, s.vertices.length);
      // Each extra vertex must lie inside the clean intersection.
      const all = new Set(s.vertices.map((p) => p.join()));
      for (const v of patch.vertices) assert(all.has(v.join()));
      for (const h of s.planes.map((row) => row.map(BigInt)))
        assert(s.vertices.every((p) => dot(p, h) <= h[3] * p[3]));
      if (s.faces.length && spec.name !== 'Large coordinates') assert(measure(s).ok);
    }
  }
  const rounded = measure(result);
  if (result.faces.length) {
    assert.equal(rounded.ok, spec.name !== 'Large coordinates');
    if (!rounded.ok) assert(measure(result, true).ok);
  }
  rows.push({
    case: spec.name,
    corners: result.vertices.length,
    triangles: result.faces.length,
    volume: result.volume.join('/'),
    buffers: rounded ? (rounded.issue ?? 'OK') : 'empty',
  });
}
console.table(rows);
for (const centre of [
  [6, 6, 0],
  [6, 6, 6],
]) {
  checkPair({ a: box(), b: box(centre), expected: 0 });
}
assert.throws(() => solid(box([0, 0, 0], [3, 0, 3])), /extent/);
assert.throws(() => solid(box([0, 0, 0], [3, 3, 3], [0, 0, 0, 0])), /rotation/);
assert.throws(() => intersect(cases[0], { order: [0, 1, 2, 3, 4, 4] }), /order/);
assert.deepEqual(intersect(cases[0]), intersect(cases[0]));
const { a, b, steps } = intersect(cases[0]);
assert(steps.slice(1).every((s) => s.change === 'cut'));
const final = steps.at(-1);
const oracle = corners([...a.planes, ...b.planes]);
let count = 0;
function permute(current, remaining) {
  if (!remaining.length) {
    verify(current, oracle);
    assert.deepEqual(current.volume, final.volume);
    assert.deepEqual(current.vertices, final.vertices);
    assert.deepEqual(current.faces, final.faces);
    assert.deepEqual(measure(current), measure(final));
    count++;
    return;
  }
  for (const i of remaining) {
    permute(
      advance(current, b.planes[i]),
      remaining.filter((j) => j !== i),
    );
  }
}
permute(a, order);
assert.equal(count, 720);
console.log(count, 'orders passed for two tilted cubes', final.volume);
let seed = 1021;
const rand = (n) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed * n) / 4294967296);
};
function sample() {
  const vec = (n, base) => [rand(n) + base, rand(n) + base, rand(n) + base];
  return box(vec(7, -3), vec(4, 1), [...vec(5, -2), 3 + rand(5)]);
}
let empty = 0;
for (let i = 0; i < 50; i++) {
  const r = checkPair({ a: sample(), b: sample() });
  if (!r.faces.length) empty++;
  else assert(measure(r).ok);
}
console.log('50 seeded pairs passed,', empty, 'empty.');
