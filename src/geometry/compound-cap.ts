import earcut from 'earcut';
import { type Point, determinantError, exact, turn } from './clipping/rational.js';

type Triangle = [number, number, number];

function inRange(ids: number[], n: number) {
  return ids.length % 3 === 0 && ids.every((i) => Number.isInteger(i) && i >= 0 && i < n);
}

// Local profile indices are bounded, so a directed pair fits exactly in a number.
function directedEdges(ids: number[], n: number) {
  const edges = new Set<number>();
  for (let i = 0; i < ids.length; i += 3) {
    const a = ids[i] as number;
    const b = ids[i + 1] as number;
    const c = ids[i + 2] as number;
    edges.add(a * n + b);
    edges.add(b * n + c);
    edges.add(c * n + a);
  }
  return edges;
}

function valid(ids: number[], xy: number[], next: Uint32Array, target: number, expected: number) {
  const n = next.length;
  if (ids.length !== target || !inRange(ids, n)) return false;
  let actual = 0;
  for (let i = 0; i < ids.length; i += 3) {
    const a = 2 * (ids[i] as number);
    const b = 2 * (ids[i + 1] as number);
    const c = 2 * (ids[i + 2] as number);
    const x = xy[a] as number;
    const y = xy[a + 1] as number;
    const u = (xy[b] as number) - x;
    const v = (xy[b + 1] as number) - y;
    const left = u * ((xy[c + 1] as number) - y);
    const right = v * ((xy[c] as number) - x);
    const cross = left - right;
    if (!Number.isFinite(cross)) return false;
    if (Math.abs(cross) <= determinantError(left, right)) {
      // Densely sampled rails can have positive turns that round to zero.
      const q = exact([xy[b] as number, xy[b + 1] as number]);
      const r = exact([xy[c] as number, xy[c + 1] as number]);
      if (turn(exact([x, y]), q, r) <= 0) return false;
    } else if (cross < 0) return false;
    actual += Math.abs(cross) / 2;
  }
  if (!Number.isFinite(actual) || Math.abs(actual - expected) > Math.max(1e-9, expected * 1e-5))
    return false;

  const edges = directedEdges(ids, n);
  if (edges.size !== ids.length) return false;
  // Strip each wall edge once. Everything left must be an interior pair.
  for (let a = 0; a < n; a++) {
    const b = next[a] as number;
    if (!edges.delete(a * n + b) && !edges.delete(b * n + a)) return false;
  }
  for (const key of edges) {
    if (!edges.has((key % n) * n + Math.floor(key / n))) return false;
  }
  return true;
}

function restore(ids: number[], xy: number[], next: Uint32Array, target: number) {
  const n = next.length;
  const edges = directedEdges(ids, n);
  const missing = new Set<number>();
  for (let a = 0; a < n; a++) {
    const b = next[a] as number;
    if (!edges.has(a * n + b) && !edges.has(b * n + a)) {
      missing.add(a);
      missing.add(b);
    }
  }
  const candidates = [...missing].sort((a, b) => a - b);
  const x = (i: number) => xy[2 * i] as number;
  const y = (i: number) => xy[2 * i + 1] as number;
  const points: Point[] = [];
  function point(i: number) {
    points[i] ??= exact([x(i), y(i)]);
    return points[i];
  }
  function split(a: number, b: number) {
    const loX = Math.min(x(a), x(b));
    const hiX = Math.max(x(a), x(b));
    const loY = Math.min(y(a), y(b));
    const hiY = Math.max(y(a), y(b));
    return candidates.find(
      (p) =>
        x(p) >= loX &&
        x(p) <= hiX &&
        y(p) >= loY &&
        y(p) <= hiY &&
        ((x(p) > loX && x(p) < hiX) || (y(p) > loY && y(p) < hiY)) &&
        turn(point(a), point(b), point(p)) === 0,
    );
  }

  // A split adds exactly one triangle. Use a stack even for long straight runs.
  const pending: Triangle[] = [];
  for (let i = ids.length - 3; i >= 0; i -= 3)
    pending.push([ids[i] as number, ids[i + 1] as number, ids[i + 2] as number]);
  const result: number[] = [];
  let budget = (target - ids.length) / 3;
  while (pending.length) {
    const tri = pending.pop() as Triangle;
    let divided = false;
    for (let i = 0; budget > 0 && i < 3; i++) {
      const a = tri[i] as number;
      const b = tri[(i + 1) % 3] as number;
      const c = tri[(i + 2) % 3] as number;
      const p = split(a, b);
      if (p === undefined) continue;
      pending.push([p, b, c], [a, p, c]);
      budget--;
      divided = true;
      break;
    }
    if (!divided) result.push(...tri);
  }
  return result;
}

export function triangulateCap(xy: number[], holes: number[], expected: number) {
  if (!Number.isFinite(expected)) throw Error('Cap area mismatch');
  const ids = tryTriangulateCap(xy, holes, expected);
  if (!ids) throw Error('Cap triangulation failed boundary or area validation');
  return ids;
}

export function tryTriangulateCap(xy: number[], holes: number[], expected: number) {
  const n = xy.length / 2;
  const target = 3 * (n + 2 * holes.length - 2);
  const next = new Uint32Array(n);
  for (let i = 0; i < n; i++) next[i] = i + 1;
  let start = 0;
  for (const end of holes) {
    next[end - 1] = start;
    start = end;
  }
  next[n - 1] = start;
  const direct = earcut(xy, holes);
  if (valid(direct, xy, next, target, expected)) return direct;

  // Change the scan direction for hole bridging, never the emitted positions.
  const sheared = xy.map((v, i) => (i % 2 ? v + (xy[i - 1] as number) : v));
  const retry = sheared.every(Number.isFinite) ? earcut(sheared, holes) : [];
  if (valid(retry, xy, next, target, expected)) return retry;
  for (const ids of [direct, retry]) {
    if (!ids.length || ids.length >= target || !inRange(ids, n)) continue;
    const repaired = restore(ids, xy, next, target);
    if (valid(repaired, xy, next, target, expected)) return repaired;
  }
  return undefined;
}
