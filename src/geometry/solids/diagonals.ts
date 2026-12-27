import type { Triangle, Tuple } from '../convex.js';
import type { Solid } from './boundary.js';
import { type Points, type V, at, corners, dot, edges, normal } from './exact.js';

// normal() crosses (b-a) and (c-a) with their denominators omitted.
function weight([a, b, c]: Points) {
  return a[3] * a[3] * b[3] * c[3];
}

// Even a forward sliver can fold through the other side of a cut.
// Require projected area to stay within a factor of two during repair.
// The full boundary audit decides whether the result is usable.
function stable(
  s: Pick<Solid, 'vertices' | 'faces' | 'sources'>,
  points: Tuple[],
  t: Triangle,
  reference?: V,
) {
  const before = corners(s.vertices, t);
  const n = normal(before);
  if (reference && dot(reference, n) <= 0n) return false;
  const after = corners(points, t);
  const projected = dot(n, normal(after)) * weight(before);
  const original = dot(n, n) * weight(after);
  return 2n * projected > original && projected < 2n * original;
}

// Change only the diagonal inside a strictly convex patch of one source
// triangle. Keep exact vertex IDs for attributes even after contraction.
export function repairDiagonals(
  s: Pick<Solid, 'vertices' | 'faces' | 'sources'>,
  points: Tuple[],
  surviving: readonly number[],
) {
  const faces = s.faces.slice();
  const directed = new Map<string, number>();
  function assign(i: number, t: Triangle) {
    faces[i] = t;
    for (const [a, b] of edges(t)) directed.set(`${a},${b}`, i);
  }
  for (const i of surviving) assign(i, at(faces, i));
  let changed = false;
  for (const i of surviving) {
    const t = at(faces, i);
    if (stable(s, points, t)) continue;
    const source = at(s.sources, i);
    const n = normal(corners(s.vertices, t));
    for (const [a, b] of edges(t)) {
      const j = directed.get(`${b},${a}`);
      if (j === undefined) continue;
      const other = at(s.sources, j);
      if (
        source.mesh !== other.mesh ||
        source.face !== other.face ||
        source.reversed !== other.reversed
      )
        continue;
      const adjacent = at(faces, j);
      const c = at(t, (t.indexOf(b) + 1) % 3);
      const d = at(adjacent, (adjacent.indexOf(a) + 1) % 3);
      const left: Triangle = [c, a, d];
      const right: Triangle = [d, b, c];
      if (!stable(s, points, left, n) || !stable(s, points, right, n)) continue;
      directed.delete(`${a},${b}`);
      directed.delete(`${b},${a}`);
      assign(i, left);
      assign(j, right);
      changed = true;
      break;
    }
  }
  return changed ? faces : undefined;
}
