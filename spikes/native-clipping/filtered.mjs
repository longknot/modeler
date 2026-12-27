// Conservative shortcut for simple, normalized rings. Reject an uncertain
// sign or junction and recompute the operation with the rational kernel.
import { visitContourPairs } from '../../src/geometry/contour-index.ts';
import { coordinates, split } from './exact.mjs';
import { clip as exact } from './native.mjs';

const retry = Symbol('exact');
const compare = (a, b) => a[0] - b[0] || a[1] - b[1];
function side(a, b, c) {
  const x = (b[0] - a[0]) * (c[1] - a[1]);
  const y = (b[1] - a[1]) * (c[0] - a[0]);
  const det = x - y;
  // Include a floor for subnormal products. Overflow or uncertain
  // cancellation also forces the exact path.
  const error = 32 * Number.EPSILON * (Math.abs(x) + Math.abs(y)) + 32 * Number.MIN_VALUE;
  if (!(Math.abs(det) > error)) throw retry;
  return det > 0;
}

function properCrossing(e, f) {
  const space = coordinates([[[[e.a, e.b, f.a, f.b]]]]);
  function segment({ a, b }) {
    const a0 = space.input(a);
    const b0 = space.input(b);
    return { a0, b0, dx: b0.x - a0.x, dy: b0.y - a0.y };
  }
  let point;
  split(segment(e), segment(f), space.node, (_, v) => {
    point = space.output(v);
  });
  if (!point || [e.a, e.b, f.a, f.b].some((p) => compare(p, point) === 0)) throw retry;
  return { p: point };
}
function pair(e, f) {
  if (e.ring === f.ring) return;
  if (
    Math.max(e.a[0], e.b[0]) < Math.min(f.a[0], f.b[0]) ||
    Math.max(e.a[1], e.b[1]) < Math.min(f.a[1], f.b[1]) ||
    Math.max(f.a[0], f.b[0]) < Math.min(e.a[0], e.b[0]) ||
    Math.max(f.a[1], f.b[1]) < Math.min(e.a[1], e.b[1])
  )
    return;
  if (side(e.a, e.b, f.a) === side(e.a, e.b, f.b) || side(f.a, f.b, e.a) === side(f.a, f.b, e.b))
    return;
  if (e.cut || f.cut || e.bit === f.bit) throw retry;
  const node = properCrossing(e, f);
  e.cut = node;
  e.toggle = f.bit;
  f.cut = node;
  f.toggle = e.bit;
}
function crosses(a, b, p) {
  if (a[1] > p[1] === b[1] > p[1]) return false;
  return side(a, b, p) === b[1] > a[1];
}
function contains(points, p) {
  let yes = false;
  for (let i = 1; i < points.length; i++) if (crosses(points[i - 1], points[i], p)) yes = !yes;
  return yes;
}
function simple(op, inputs) {
  if (inputs.length > 30) throw retry;
  const all = (1 << inputs.length) - 1;
  function inside(m) {
    if (op === 'intersection') return m === all;
    if (op === 'difference') return m === 1;
    if (op === 'union') return m !== 0;
    let odd = false;
    for (let k = m; k; k &= k - 1) odd = !odd;
    return odd;
  }
  const rings = [];
  const edges = [];
  let minX = Number.NEGATIVE_INFINITY;
  let minY = Number.NEGATIVE_INFINITY;
  let maxX = Number.POSITIVE_INFINITY;
  let maxY = Number.POSITIVE_INFINITY;
  for (const [i, polys] of inputs.entries()) {
    let x0 = Number.POSITIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (const poly of polys)
      for (const points of poly) {
        const n = points.length - Number(compare(points[0], points.at(-1)) === 0);
        if (n < 3) throw retry;
        const ring = [];
        rings.push(ring);
        for (let j = 0; j < n; j++) {
          const a = points[j];
          const b = points[(j + 1) % n];
          side(points[(j + n - 1) % n], a, b);
          const edge = { a, b, ring, bit: 1 << i, start: { p: a }, cut: null, toggle: 0 };
          edges.push(edge);
          ring.push(edge);
          x0 = Math.min(a[0], x0);
          x1 = Math.max(a[0], x1);
          y0 = Math.min(a[1], y0);
          y1 = Math.max(a[1], y1);
        }
      }
    minX = Math.max(minX, x0);
    minY = Math.max(minY, y0);
    maxX = Math.min(maxX, x1);
    maxY = Math.min(maxY, y1);
    if (op === 'intersection' && (minX >= maxX || minY >= maxY)) return [];
  }
  if (edges.length > 8192) throw retry;
  visitContourPairs(edges, (i, j) => pair(edges[i], edges[j]));
  const kept = [];
  function emit(u, v, mask, bit) {
    const left = inside(mask | bit);
    const right = inside(mask);
    if (left === right) return;
    const a = left ? u : v;
    const b = left ? v : u;
    if (a.next || b.incoming) throw retry;
    a.next = b;
    b.incoming = true;
    kept.push(a);
  }
  for (const ring of rings) {
    const first = ring[0];
    let mask = 0;
    // The start cannot coincide with another boundary on this path.
    for (const edge of edges)
      if (edge.bit !== first.bit && crosses(edge.a, edge.b, first.a)) mask ^= edge.bit;
    const initial = mask;
    for (let i = 0; i < ring.length; i++) {
      const edge = ring[i];
      if (edge.cut) {
        emit(edge.start, edge.cut, mask, edge.bit);
        mask ^= edge.toggle;
      }
      emit(edge.cut ?? edge.start, ring[(i + 1) % ring.length].start, mask, edge.bit);
    }
    if (mask !== initial) throw retry;
  }
  const polys = [];
  const holes = [];
  for (const start of kept) {
    if (start.used) continue;
    const path = [];
    let next = start;
    let first = 0;
    do {
      if (!next || next.used) throw retry;
      next.used = true;
      if (path.length && compare(next.p, path[first]) < 0) first = path.length;
      path.push(next.p);
      next = next.next;
    } while (next !== start);
    const points = path.slice(first).concat(path.slice(0, first), [path[first]]);
    if (side(points.at(-2), points[0], points[1])) polys.push([points]);
    else holes.push(points);
  }
  polys.sort((a, b) => compare(a[0][0], b[0][0]));
  holes.sort((a, b) => compare(a[0], b[0]));
  for (const h of holes) {
    let parent;
    for (const poly of polys)
      if (contains(poly[0], h[0]) && (!parent || contains(parent[0], poly[0][0]))) parent = poly;
    if (!parent) throw retry;
    parent.push(h);
  }
  return polys;
}
export function attempt(op, inputs) {
  try {
    return simple(op, inputs);
  } catch (error) {
    if (error !== retry) throw error;
    return null;
  }
}
export function clip(op, ...inputs) {
  return attempt(op, inputs) ?? exact(op, ...inputs);
}
export default Object.fromEntries(
  ['union', 'intersection', 'difference', 'xor'].map((op) => [
    op,
    (...inputs) => clip(op, ...inputs),
  ]),
);
