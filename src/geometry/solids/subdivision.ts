import { type Point, lineSide, cross as lineThrough, sign } from '../clipping/rational.js';
import type { Triangle, Tuple } from '../convex.js';
import { edgeKey } from './boundary.js';
import {
  type Face,
  type Points,
  at,
  cartesian,
  compare,
  corners,
  edges,
  planeProjection,
  requireSolid,
} from './exact.js';

// Endpoints and segments come from one embedded surface intersecting
// a single triangle. No two constraints may cross in their interiors.
// Complete this straight line graph using only existing points. This
// also handles isolated points, open chains, holes and seam junctions.
export function subdivide(face: Face, hits: Tuple[][], rim: readonly Tuple[]): Points[] {
  if (!hits.length && !rim.length) return [face.t];
  const unique = new Map<string, Tuple>();
  for (const p of [...face.t, ...rim, ...hits.flat()]) unique.set(p.join(), p);
  const points = [...unique.values()];
  const n = points.length;
  requireSolid(n <= 128, 'Solid face subdivision limit');
  if (n === 3) return [face.t];
  const ids = new Map(points.map((p, i) => [p.join(), i]));
  const { axis, project } = planeProjection(face.n);
  const winding = face.n[axis] > 0n ? 1 : -1;
  const projected = points.map(project);
  const lines: Point[] = [];
  const directions = new Int8Array(n * n * n);
  function turn(i: number, j: number, k: number) {
    if (i === k || j === k) return 0;
    const edge = i * n + j;
    const index = edge * n + k;
    const known = directions[index];
    if (known) return known - 2;
    lines[edge] ??= lineThrough(at(projected, i), at(projected, j));
    const result = winding * lineSide(lines[edge], at(projected, k));
    // Cyclic permutations preserve orientation. Swapping two points
    // negates it. Bias both signs by 2 so a collinear hit is not a miss.
    const forward = 2 + result;
    const reverse = 2 - result;
    directions[index] = forward;
    directions[(j * n + k) * n + i] = forward;
    directions[(k * n + i) * n + j] = forward;
    directions[(j * n + i) * n + k] = reverse;
    directions[(i * n + k) * n + j] = reverse;
    directions[(k * n + j) * n + i] = reverse;
    return result;
  }
  // The first differing XYZ coordinate varies strictly along a segment.
  // An interior point must therefore lie in its open lexicographic interval.
  function ranks(order: number[]) {
    const result: number[] = [];
    for (const [k, i] of order.entries()) result[i] = k;
    return result;
  }
  const order = [...points.keys()].sort((i, j) => compare(at(points, i), at(points, j)));
  const rank = ranks(order);
  // Stable sorting breaks equal Y (XY) or Z (XZ, YZ) coordinates by XYZ.
  // Both orders are strict along every segment, even on an axis-aligned edge.
  const secondaryAxis = axis === 2 ? 1 : 2;
  const second = ranks(
    order.sort((i, j) => {
      const a = at(points, i);
      const b = at(points, j);
      return sign(a[secondaryAxis] * b[3] - b[secondaryAxis] * a[3]);
    }),
  );
  const adjacency = points.map(() => new Set<number>());
  const segments: { u: number; v: number; lo1: number; hi1: number; lo2: number; hi2: number }[] =
    [];
  // Shortest-first candidates often fail in runs for the same reason.
  // Required edges have already been split at every interior point.
  let pointsFirst = true;
  function throughPoint(a: number, b: number) {
    return points.some((_, k) => between(a, b, k));
  }
  function connect(a: number, b: number, optional = false) {
    if (at(adjacency, a).has(b)) return true;
    if (optional && pointsFirst && throughPoint(a, b)) return false;
    const lo1 = Math.min(at(rank, a), at(rank, b));
    const hi1 = Math.max(at(rank, a), at(rank, b));
    const lo2 = Math.min(at(second, a), at(second, b));
    const hi2 = Math.max(at(second, a), at(second, b));
    // Recent edges often block the next diagonal. Test their cached lines first.
    for (let k = segments.length - 1; k >= 0; k--) {
      const edge = at(segments, k);
      if (hi1 <= edge.lo1 || edge.hi1 <= lo1 || hi2 <= edge.lo2 || edge.hi2 <= lo2) continue;
      const { u, v } = edge;
      if (turn(u, v, a) * turn(u, v, b) < 0 && turn(a, b, u) * turn(a, b, v) < 0) {
        if (optional) pointsFirst = false;
        return false;
      }
    }
    if (optional && !pointsFirst && throughPoint(a, b)) {
      pointsFirst = true;
      return false;
    }
    at(adjacency, a).add(b);
    at(adjacency, b).add(a);
    segments.push({ u: a, v: b, lo1, hi1, lo2, hi2 });
    return true;
  }
  function spans(ranks: number[], i: number, j: number, k: number) {
    const r = at(ranks, k);
    return (at(ranks, i) - r) * (at(ranks, j) - r) < 0;
  }
  function between(i: number, j: number, k: number) {
    return spans(rank, i, j, k) && spans(second, i, j, k) && turn(i, j, k) === 0;
  }
  let border = 0;
  function constrain(a: Tuple, b: Tuple) {
    const i = ids.get(a.join());
    const j = ids.get(b.join());
    requireSolid(i !== undefined && j !== undefined && i !== j, 'Invalid solid constraint');
    const chain = [i, j];
    for (const k of points.keys()) if (between(i, j, k)) chain.push(k);
    chain.sort((l, r) => at(rank, l) - at(rank, r));
    for (let l = 1; l < chain.length; l++)
      requireSolid(connect(at(chain, l - 1), at(chain, l)), 'Crossing solid constraints');
    return chain.length - 1;
  }
  for (const [a, b] of edges(face.t)) border += constrain(a, b);
  for (const line of hits) if (line.length === 2) constrain(at(line, 0), at(line, 1));

  // Short diagonals first is only a quality heuristic. All visibility
  // decisions and the final triangulation audit use exact predicates.
  const xyz = points.map(cartesian);
  const choices: { i: number; j: number; length: number }[] = [];
  for (const [i, p] of xyz.entries())
    for (let j = 0; j < i; j++) {
      const q = at(xyz, j);
      choices.push({ i, j, length: Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) });
    }
  for (const { i, j } of choices.sort((a, b) => a.length - b.length)) {
    if (segments.length === 3 * n - 3 - border) break;
    connect(i, j, true);
  }
  requireSolid(segments.length === 3 * n - 3 - border, 'Incomplete solid triangulation');
  // Take the first ray on the left of each directed edge.
  const triangles: Triangle[] = [];
  const used = new Set<string>();
  for (const [i, neighbours] of adjacency.entries())
    for (const j of neighbours) {
      let k: number | undefined;
      for (const next of neighbours)
        if (turn(i, j, next) > 0 && (k === undefined || turn(i, next, k) > 0)) k = next;
      if (k === undefined || i > j || i > k) continue;
      requireSolid(at(adjacency, j).has(k), 'Unclosed subdivision');
      triangles.push([i, j, k]);
      for (const [u, v] of edges([i, j, k])) used.add(edgeKey(u, v));
    }
  requireSolid(
    used.size === segments.length && triangles.length === 2 * n - 2 - border,
    'Missing solid constraint',
  );
  return triangles.map((t) => corners(points, t));
}
