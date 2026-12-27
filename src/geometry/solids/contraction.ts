import type { Triangle, Tuple } from '../convex.js';
import { at, edges, requireSolid } from './exact.js';

// Keep the original face slots for corner attributes. Only the working
// triangles and the vertex-to-face incidence change during contraction.
export function contracted(input: readonly Triangle[], points: readonly Tuple[]) {
  const faces = new Map(input.entries());
  const keys = points.map((p) => p.join());
  const first = new Map<string, number>();
  const pairs: [number, number][] = [];
  for (const [b, key] of keys.entries()) {
    const a = first.get(key);
    if (a === undefined) first.set(key, b);
    else pairs.push([a, b]);
  }
  if (!pairs.length) return faces;

  const incident = points.map(() => new Set<number>());
  for (const [i, t] of faces) for (const v of t) at(incident, v).add(i);

  function triangle(i: number) {
    const t = faces.get(i);
    requireSolid(t !== undefined, 'Missing incident triangle');
    return t;
  }
  function neighbours(slots: Set<number>) {
    const ids = new Set<number>();
    for (const i of slots) for (const v of triangle(i)) ids.add(v);
    return ids;
  }

  // A blocked pair leaves both maps untouched. Contracting another
  // edge can bring the endpoints together or change their common link.
  function contract(a: number, b: number) {
    const left = at(incident, a);
    const right = at(incident, b);
    const shared = [...right].filter((i) => left.has(i));
    if (shared.length !== 2) return false;
    const opposite = new Set<number>();
    for (const i of shared) for (const v of triangle(i)) if (v !== a && v !== b) opposite.add(v);
    if (opposite.size !== 2) return false;
    const adjacent = neighbours(left);
    for (const v of neighbours(right))
      if (v !== a && v !== b && adjacent.has(v) && !opposite.has(v)) return false;

    for (const i of shared) {
      for (const v of triangle(i)) at(incident, v).delete(i);
      faces.delete(i);
    }
    for (const i of right) {
      const [x, y, z] = triangle(i);
      faces.set(i, [x === b ? a : x, y === b ? a : y, z === b ? a : z]);
      left.add(i);
    }
    right.clear();
    return true;
  }

  // Preserve the original index order whenever it works. Each deferred
  // pair contributes one remaining duplicate, regardless of survivor ID.
  let pending = 0;
  for (const [a, b] of pairs) if (!contract(a, b)) pending++;
  while (pending) {
    const before = pending;
    let adjacent = false;
    for (const t of faces.values()) {
      for (const [a, b] of edges(t)) {
        if (a >= b || keys[a] !== keys[b]) continue;
        adjacent = true;
        if (!contract(a, b)) continue;
        pending--;
        break;
      }
    }
    requireSolid(
      pending < before,
      adjacent ? 'Float32 edge link changed' : 'Unsafe Float32 vertex collapse',
    );
  }
  return faces;
}
