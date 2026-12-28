import { type Point, lineSide, cross as lineThrough, sign } from '../clipping/rational.js';
import type { Tuple } from '../convex.js';
import { type Face, at, distance, planeProjection } from './exact.js';

function planeSign(face: Face, p: Tuple) {
  return sign(distance(face, p));
}

// Candidates are grouped by query face. Bound the cache to that face and
// leave reverse tests uncached so they never evict its entries.
export function planeSigns() {
  let current: Face | undefined;
  const signs = new Map<Tuple, number>();
  return (face: Face, p: Tuple) => {
    if (current !== face) {
      signs.clear();
      current = face;
    }
    const known = signs.get(p);
    if (known !== undefined) return known;
    const value = planeSign(face, p);
    signs.set(p, value);
    return value;
  };
}

function outside(a: Point, b: Point, winding: bigint, other: readonly Point[]) {
  const exterior = winding > 0n ? -1 : 1;
  const line = lineThrough(a, b);
  return other.every((q) => lineSide(line, q) === exterior);
}

// Only for nondegenerate faces from one indexed boundary. Tuple identity
// denotes a shared index. False means the general pair check is required.
export function sharedContact(
  a: Face,
  b: Face,
  classify: ReturnType<typeof planeSigns> = planeSign,
): boolean {
  const shared = a.t.filter((p) => b.t.includes(p));
  if (shared.length === 2) {
    const r = b.t.find((p) => !a.t.includes(p));
    if (!r) return false;
    if (classify(a, r)) return true;
    const i = a.t.findIndex((p) => !b.t.includes(p));
    const { axis, project } = planeProjection(a.n);
    const start = project(at(a.t, (i + 1) % 3));
    const end = project(at(a.t, (i + 2) % 3));
    return outside(start, end, a.n[axis], [project(r)]);
  }
  if (shared.length !== 1) return false;
  const p = at(shared, 0);
  const i = a.t.indexOf(p);
  const j = b.t.indexOf(p);
  const q = at(b.t, (j + 1) % 3);
  const r = at(b.t, (j + 2) % 3);
  const u = classify(a, q);
  const v = classify(a, r);
  if (u * v > 0) return true;
  const s = at(a.t, (i + 1) % 3);
  const t = at(a.t, (i + 2) % 3);
  if (u || v) {
    const x = planeSign(b, s);
    const y = planeSign(b, t);
    if (x * y > 0) return true;
    // Orient the intersection line by N_a × N_b. Its coefficients
    // in the two edge bases have signs (-y,x) and (v,-u). Take one
    // nonzero sign from each pair to compare the rays starting at p.
    return (x || -y) * (v || -u) < 0;
  }
  const { axis, project } = planeProjection(a.n);
  const vertex = project(p);
  const left = [project(s), project(t)] as const;
  const right = [project(q), project(r)] as const;
  return (
    outside(vertex, left[0], a.n[axis], right) ||
    outside(left[1], vertex, a.n[axis], right) ||
    outside(vertex, right[0], b.n[axis], left) ||
    outside(right[1], vertex, b.n[axis], left)
  );
}

function separates(face: Point[], other: Point[], winding: bigint): boolean {
  return face.some((p, i) => outside(p, at(face, (i + 1) % 3), winding, other));
}

// Only after meet establishes a common plane.
export function coplanarSeparated(a: Face, b: Face): boolean {
  if (a.t.some((p) => b.t.includes(p))) return false;
  const { axis, project } = planeProjection(a.n);
  const left = a.t.map(project);
  const right = b.t.map(project);
  return separates(left, right, a.n[axis]) || separates(right, left, b.n[axis]);
}
