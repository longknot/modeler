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
  requireSolid,
  side,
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
  const directions = new Int8Array(n * n * n);
  function turn(i: number, j: number, k: number) {
    const index = (i * n + j) * n + k;
    const known = directions[index];
    if (known) return known - 2;
    const value = side(face.n, at(points, i), at(points, j), at(points, k));
    const result = value < 0n ? -1 : value > 0n ? 1 : 0;
    directions[index] = 2 + result;
    return result;
  }
  const adjacency = points.map(() => new Set<number>());
  const segments: [number, number][] = [];
  function connect(a: number, b: number) {
    if (at(adjacency, a).has(b)) return true;
    for (const [u, v] of segments)
      if (turn(a, b, u) * turn(a, b, v) < 0 && turn(u, v, a) * turn(u, v, b) < 0) return false;
    at(adjacency, a).add(b);
    at(adjacency, b).add(a);
    segments.push([a, b]);
    return true;
  }
  function between(i: number, j: number, k: number) {
    return (
      turn(i, j, k) === 0 &&
      compare(at(points, i), at(points, k)) * compare(at(points, j), at(points, k)) < 0
    );
  }
  let border = 0;
  function constrain(a: Tuple, b: Tuple) {
    const i = ids.get(a.join());
    const j = ids.get(b.join());
    requireSolid(i !== undefined && j !== undefined && i !== j, 'Invalid solid constraint');
    const chain = [i, j];
    for (const k of points.keys()) if (between(i, j, k)) chain.push(k);
    chain.sort((l, r) => compare(at(points, l), at(points, r)));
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
    if (at(adjacency, i).has(j) || points.some((_, k) => between(i, j, k))) continue;
    connect(i, j);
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
