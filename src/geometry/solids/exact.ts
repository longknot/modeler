import type { Vec3 } from '../../ir/index.js';
import { type Point, binary64, dyadic, gcd, sign, turn } from '../clipping/rational.js';
import type { Triangle, Tuple } from '../convex.js';
import type { GeometryDiagnostic } from '../types.js';
import type { FaceIndex } from './spatial.js';

export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; diagnostics: readonly GeometryDiagnostic[] };
export function checked<T>(code: string, run: () => T): Result<T> {
  try {
    return { ok: true, value: run() };
  } catch (error) {
    return {
      ok: false,
      diagnostics: [{ code, message: error instanceof Error ? error.message : 'Invalid solid' }],
    };
  }
}
export function requireSolid(value: unknown, reason: string): asserts value {
  if (!value) throw Error(reason);
}
export type V = readonly [bigint, bigint, bigint];
export type Points = readonly [Tuple, Tuple, Tuple];
export type Fraction = readonly [bigint, bigint];
export type FractionInputs = 'raw' | 'reduced';
export function add([a, b]: Fraction, [c, d]: Fraction, inputs: FractionInputs = 'raw'): Fraction {
  const reduced = inputs === 'reduced';
  if (reduced && !a) return [c, d];
  if (reduced && !c) return [a, b];
  const h = b === d ? b : gcd(b, d);
  if (reduced && h === 1n) return [a * d + c * b, b * d];
  const p = b / h;
  const n = b === d ? a + c : a * (d / h) + c * p;
  if (!n) return [0n, 1n];
  // For reduced inputs n is coprime to p and d/h. Raw determinants
  // can still share factors with either, even when h is one.
  const w = p * d;
  const k = gcd(n, reduced ? h : w);
  return k === 1n ? [n, w] : [n / k, w / k];
}
// Only the reducer certifies tuples for reuse by the split planner.
declare const reduced: unique symbol;
export type CanonicalTuple = Tuple & { readonly [reduced]: true };
export function canonical([x, y, z, w]: Tuple): CanonicalTuple {
  const k = gcd(gcd(x, y), gcd(z, w)) * (w < 0n ? -1n : 1n);
  return [x / k, y / k, z / k, w / k] as const as CanonicalTuple;
}
export function exactPoint(p: Vec3): Tuple {
  requireSolid(p.every(Number.isFinite), 'Nonfinite position');
  const [[x, i], [y, j], [z, k]] = [dyadic(p[0]), dyadic(p[1]), dyadic(p[2])] as const;
  const m = Math.max(i, j, k);
  return canonical([x << BigInt(m - i), y << BigInt(m - j), z << BigInt(m - k), 1n << BigInt(m)]);
}
export function cartesian([x, y, z, w]: Tuple): Vec3 {
  const [a, b] = binary64({ x, y, w });
  return [a, b, binary64({ x: z, y: 0n, w })[0]];
}
export function at<T>(values: readonly T[], i: number): T {
  const item = values[i];
  requireSolid(item !== undefined, 'Invalid solid index');
  return item;
}
export function corners(v: readonly Tuple[], [a, b, c]: Triangle): Points {
  return [at(v, a), at(v, b), at(v, c)];
}
export function edges<T>([a, b, c]: readonly [T, T, T]): [T, T][] {
  return [
    [a, b],
    [b, c],
    [c, a],
  ];
}
export function offset(a: Tuple, b: Tuple): V {
  return [a[0] * b[3] - b[0] * a[3], a[1] * b[3] - b[1] * a[3], a[2] * b[3] - b[2] * a[3]];
}
export function dot(a: V | Tuple, b: V | Tuple) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
export function cross(a: V | Tuple, b: V | Tuple): V {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function normal([a, b, c]: Points) {
  return cross(offset(b, a), offset(c, a));
}
// On a common plane, cyclic projection preserves the sign of the
// selected normal component for each face independently.
export function planeProjection(n: V) {
  const axis = n[2] ? 2 : n[1] ? 1 : 0;
  const u = (axis + 1) % 3;
  const v = (axis + 2) % 3;
  const project = (p: Tuple): Point => ({ x: at(p, u), y: at(p, v), w: p[3] });
  return { axis, project } as const;
}
export function side(n: V, a: Tuple, b: Tuple, p: Tuple) {
  return dot(n, cross(offset(b, a), offset(p, a)));
}
export function triangle(t: Points, position: (p: Tuple, corner: number) => Vec3 = cartesian) {
  const n = normal(t);
  requireSolid(n.some(Boolean), 'Degenerate solid triangle');
  const xyz = t.map(position);
  const bounds = ([0, 1, 2] as const).map((k) => {
    const values = xyz.map((p) => p[k]);
    return [Math.min(...values), Math.max(...values)] as const;
  });
  return { t, n, bounds };
}
export type Face = ReturnType<typeof triangle>;
// Only the axis-aligned bounds use rounded positions. Leave exact corners
// intact for normals, diagonal projections and intersection predicates.
export function indexedFaces(vertices: readonly Tuple[], faces: readonly Triangle[]): Face[] {
  const xyz: Vec3[] = [];
  return faces.map((ids) =>
    triangle(corners(vertices, ids), (p, i) => {
      const id = at(ids, i);
      xyz[id] ??= cartesian(p);
      return xyz[id];
    }),
  );
}
export type Box = Pick<Face, 'bounds'>;
export function separated(a: Box, b: Box) {
  const x = a.bounds;
  const y = b.bounds;
  for (let i = 0; i < x.length; i++) {
    const u = at(x, i);
    const v = at(y, i);
    if (u[0] > v[1] || u[1] < v[0]) return true;
  }
  return false;
}
// Keep the full homogeneous scale for edge interpolation.
function planeTerm(n: bigint, p: Tuple, o: Tuple, i: 0 | 1 | 2) {
  return n ? n * (p[i] * o[3] - o[i] * p[3]) : 0n;
}
export function distance(f: Face, p: Tuple) {
  const n = f.n;
  const o = f.t[0];
  return planeTerm(n[0], p, o, 0) + planeTerm(n[1], p, o, 1) + planeTerm(n[2], p, o, 2);
}
export function covers(f: Face, p: Tuple) {
  return edges(f.t).every(([a, b]) => side(f.n, a, b, p) >= 0n);
}
function section([p, q, r]: Points, f: Face) {
  const hit: Tuple[] = [];
  function edge(a: Tuple, b: Tuple, s: bigint, d: bigint) {
    if (!s) hit.push(a);
    else if (d && s < 0n !== d < 0n) {
      // Opposite signs give a positive-weight representative in either
      // edge direction. Interval comparisons ignore the common factor.
      const left = d < 0n ? -d : d;
      const right = s < 0n ? -s : s;
      const x = (i: number) => left * at(a, i) + right * at(b, i);
      hit.push([x(0), x(1), x(2), x(3)]);
    }
  }
  const dp = distance(f, p);
  const dq = distance(f, q);
  const dr = distance(f, r);
  edge(p, q, dp, dq);
  edge(q, r, dq, dr);
  edge(r, p, dr, dp);
  return hit;
}
export function compare(a: Tuple, b: Tuple) {
  return (
    sign(a[0] * b[3] - b[0] * a[3]) ||
    sign(a[1] * b[3] - b[1] * a[3]) ||
    sign(a[2] * b[3] - b[2] * a[3])
  );
}
// A nonparallel pair meets in a closed interval, possibly a point.
// A null result denotes a common plane. Endpoints are exact but may
// be unreduced. Canonicalize before keying, never for comparisons alone.
export function meet(a: Face, b: Face): Tuple[] | null {
  if (separated(a, b)) return [];
  const u = section(a.t, b);
  if (u.length === 3) return null;
  if (!u.length) return [];
  const v = section(b.t, a);
  if (!v.length) return [];
  u.sort(compare);
  v.sort(compare);
  const start = at(u, 0);
  const end = at(u, u.length - 1);
  const first = compare(start, at(v, 0)) > 0 ? start : at(v, 0);
  const last = compare(end, at(v, v.length - 1)) < 0 ? end : at(v, v.length - 1);
  const order = compare(first, last);
  return order === 0 ? [first] : order < 0 ? [first, last] : [];
}

// Exact ray parity. Retry when a ray hits a triangle boundary or
// lies entirely in a supporting plane.
export function inside(p: Tuple, index: FaceIndex, xyz = cartesian(p)) {
  direction: for (let k = 0n; k < 64n; k++) {
    const ray: V = [1n, k, k * k];
    // Along this ray both projected coordinates are constant. The
    // projected triangle's winding is the sign of its normal dot ray.
    const project = ([x, y, z, w]: Tuple): Point => ({ x: y - k * x, y: z - ray[2] * x, w });
    const q = project(p);
    let odd = false;
    for (const id of index.point(xyz, ray)) {
      const f = at(index.faces, id);
      const d = distance(f, p);
      const winding = sign(k ? dot(f.n, ray) : f.n[0]);
      if (!winding) {
        if (!d) continue direction;
        continue;
      }
      if (sign(d) !== -winding) continue;
      const a = project(f.t[0]);
      const b = project(f.t[1]);
      const c = project(f.t[2]);
      // A zero on an edge extension is harmless if another edge excludes q.
      const least = Math.min(
        winding * turn(a, b, q),
        winding * turn(b, c, q),
        winding * turn(c, a, q),
      );
      if (least < 0) continue;
      if (!least) continue direction;
      odd = !odd;
    }
    return odd;
  }
  throw Error('Ambiguous solid classification');
}
