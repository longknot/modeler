import assert from 'node:assert/strict';
import { cross, dot, gcd, normal, offset } from '../folded-seam/fold.mjs';
import { auditShell } from '../tetra-section/section.mjs';
import { intersect } from './intersect.mjs';

// Independent half-space oracle. Enumerate plane triples and solve for
// their unique intersection by Cramer's rule, without walking mesh edges.
export function corners(planes) {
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
export function verify(s, expected) {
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
export function checkPair(spec, runPair = intersect) {
  const run = runPair(spec);
  assert.equal(run.steps.length, run.b.planes.length + 1);
  const { a, b } = run;
  const oracle = corners([...a.planes, ...b.planes]);
  const result = last(run);
  verify(result, oracle);
  if (spec.expected !== undefined) assert.deepEqual(result.volume, [BigInt(spec.expected), 1n]);
  const reversed = last(runPair(spec, { order: run.sequence.slice().reverse() }));
  const swapped = last(runPair(spec, { swap: true }));
  for (const other of [reversed, swapped]) {
    verify(other, oracle);
    assert.deepEqual(other.volume, result.volume);
    assert.deepEqual(other.vertices, result.vertices);
    assert.deepEqual(other.faces, result.faces);
  }
  for (let i = 0; i < run.steps.length; i++) {
    const step = run.steps[i];
    verify(step, corners([...a.planes, ...b.planes.slice(0, i)]));
    if (i) {
      const [n, d] = run.steps[i - 1].volume;
      assert(step.volume[0] * d <= n * step.volume[1]);
    }
  }
  return result;
}
