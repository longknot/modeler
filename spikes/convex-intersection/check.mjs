import assert from 'node:assert/strict';
import { cross, dot, gcd, normal, offset } from '../folded-seam/fold.mjs';
import { auditShell } from '../tetra-section/section.mjs';
import { box, cases } from './cases.mjs';
import { advance, intersect, measure, order, solid } from './intersect.mjs';

// Independent half-space oracle. Enumerate plane triples and solve for
// their unique intersection by Cramer's rule, without walking mesh edges.
function corners(planes) {
  const ns = planes.map((p) => p.map(BigInt));
  const candidates = new Map();
  for (let i = 0; i < ns.length; i++)
    for (let j = 0; j < i; j++)
      for (let k = 0; k < j; k++) {
        const a = ns[i];
        const b = ns[j];
        const c = ns[k];
        const u = cross(b, c);
        const v = cross(c, a);
        const w = cross(a, b);
        const det = dot(a, u);
        if (!det) continue;
        const raw = [...u.map((x, m) => x * a[3] + v[m] * b[3] + w[m] * c[3]), det];
        const factor = raw.reduce(gcd, 0n) * (det < 0n ? -1n : 1n);
        const p = raw.map((x) => x / factor);
        if (ns.every((n) => dot(n, p) <= n[3] * p[3])) candidates.set(p.join(), p);
      }
  const [a, b, ...rest] = candidates.values();
  if (!a || !b) return [];
  const c = rest.find((p) => normal(a, b, p).some(Boolean));
  if (!c || !rest.some((p) => dot(normal(a, b, c), offset(p, a)) !== 0n)) return [];
  return [...candidates.keys()].sort();
}
function verify(s, expected) {
  assert.deepEqual(s.vertices.map((p) => p.join()).sort(), expected);
  assert.equal(new Set(s.faces.flat()).size, s.vertices.length);
  if (!expected.length) {
    assert.deepEqual(s.volume, [0n, 1n]);
    assert.deepEqual(s.faces, []);
    return;
  }
  assert.deepEqual(auditShell(s.vertices, s.faces).volume, s.volume);
}
const last = (run) => run.steps.at(-1);
function checkPair(spec) {
  const run = intersect(spec);
  assert.equal(run.steps.length, 7);
  const { a, b } = run;
  const oracle = corners([...a.planes, ...b.planes]);
  const result = last(run);
  verify(result, oracle);
  if (spec.expected !== undefined) assert.deepEqual(result.volume, [BigInt(spec.expected), 1n]);
  const reversed = last(intersect(spec, { order: order.slice().reverse() }));
  const swapped = last(intersect(spec, { swap: true }));
  for (const other of [reversed, swapped]) {
    verify(other, oracle);
    assert.deepEqual(other.volume, result.volume);
    assert.deepEqual(other.vertices, result.vertices);
    assert.deepEqual(other.faces, result.faces);
  }
  for (let i = 0; i <= 6; i++) {
    const step = run.steps[i];
    verify(step, corners([...a.planes, ...b.planes.slice(0, i)]));
    if (i) {
      const [n, d] = run.steps[i - 1].volume;
      assert(step.volume[0] * d <= n * step.volume[1]);
    }
  }
  return result;
}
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
