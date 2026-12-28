import type { Tuple } from '../convex.js';
import { type Face, at, distance, side } from './exact.js';

function sameSide(u: bigint, v: bigint): boolean {
  return (u > 0n && v > 0n) || (u < 0n && v < 0n);
}

// In the common plane, the interior is on the positive side of each
// directed edge. A strict exterior test excludes contact beyond p.
function outside(a: Face, p: Tuple, next: Tuple, prev: Tuple, q: Tuple, r: Tuple): boolean {
  return (
    (side(a.n, p, next, q) < 0n && side(a.n, p, next, r) < 0n) ||
    (side(a.n, prev, p, q) < 0n && side(a.n, prev, p, r) < 0n)
  );
}

// Only for nondegenerate faces from one indexed boundary. Tuple identity
// denotes a shared index. False means the general pair check is required.
export function sharedContact(a: Face, b: Face): boolean {
  const shared = a.t.filter((p) => b.t.includes(p));
  if (shared.length === 2) {
    const r = b.t.find((p) => !a.t.includes(p));
    if (!r) return false;
    // Distinct planes meet along the shared line. In a common plane
    // test the opposite vertex against the shared edge in a's winding.
    if (distance(a, r) !== 0n) return true;
    const i = a.t.findIndex((p) => !b.t.includes(p));
    return side(a.n, at(a.t, (i + 1) % 3), at(a.t, (i + 2) % 3), r) < 0n;
  }
  if (shared.length !== 1) return false;
  const p = at(shared, 0);
  const i = a.t.indexOf(p);
  const j = b.t.indexOf(p);
  const q = at(b.t, (j + 1) % 3);
  const r = at(b.t, (j + 2) % 3);
  const u = distance(a, q);
  const v = distance(a, r);
  if (sameSide(u, v)) return true;
  const s = at(a.t, (i + 1) % 3);
  const t = at(a.t, (i + 2) % 3);
  if (u || v) return sameSide(distance(b, s), distance(b, t));
  return outside(a, p, s, t, q, r) || outside(b, p, q, r, s, t);
}
