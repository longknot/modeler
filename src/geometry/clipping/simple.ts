import { visitContourPairs } from '../contour-index.js';
import { type Pair, binary64, exact, intersection } from './rational.js';
import { type Loop, type Membership, type Region, at, group, isHole } from './regions.js';

// Ordinary loops have a unique successor at each retained vertex. Ambiguous
// signs, multiple cuts and shared junctions require the general arrangement.
const general = Symbol('general clipping');
interface Vertex {
  point: Pair;
  next?: Vertex;
  incoming?: boolean;
  visited?: boolean;
}
interface Edge {
  a: Pair;
  b: Pair;
  start: Vertex;
  end: Vertex;
  bit: bigint;
  ring: Pair[];
  cut?: { node: Vertex; toggle: bigint };
}
const compare = ([x, y]: Pair, [u, v]: Pair) => x - u || y - v;

function turn(a: Pair, b: Pair, c: Pair) {
  const x = (b[0] - a[0]) * (c[1] - a[1]);
  const y = (b[1] - a[1]) * (c[0] - a[0]);
  const determinant = x - y;
  // Include the absolute floor for subnormal products. Overflow, collinearity
  // and cancellation too close to call all trigger exact evaluation.
  const error = 32 * (Number.EPSILON * (Math.abs(x) + Math.abs(y)) + Number.MIN_VALUE);
  if (!(Math.abs(determinant) > error)) throw general;
  return Math.sign(determinant);
}
function crosses(a: Pair, b: Pair, p: Pair) {
  const up = b[1] > p[1];
  return a[1] > p[1] !== up && turn(a, b, p) > 0 === up;
}

function cut(e: Edge, f: Edge) {
  // The same cached ring may occur in multiple operand slots.
  if (e.ring === f.ring && e.bit === f.bit) return;
  for (const d of [0, 1] as const) {
    if (
      Math.max(e.a[d], e.b[d]) < Math.min(f.a[d], f.b[d]) ||
      Math.max(f.a[d], f.b[d]) < Math.min(e.a[d], e.b[d])
    )
      return;
  }
  if (turn(e.a, e.b, f.a) === turn(e.a, e.b, f.b) || turn(f.a, f.b, e.a) === turn(f.a, f.b, e.b))
    return;
  if (e.bit === f.bit || e.cut || f.cut) throw general;
  const point = binary64(intersection(exact(e.a), exact(e.b), exact(f.a), exact(f.b)));
  if ([e.a, e.b, f.a, f.b].some((p) => compare(p, point) === 0)) throw general;
  const node = { point };
  e.cut = { node, toggle: f.bit };
  f.cut = { node, toggle: e.bit };
}

function simple(inputs: Region[], inside: Membership): Region {
  const edges: Edge[] = [];
  const rings: Edge[][] = [];
  for (const [i, region] of inputs.entries()) {
    const bit = 1n << BigInt(i);
    for (const polygon of region)
      for (const ring of polygon) {
        const nodes = ring.map((point) => ({ point }));
        const path: Edge[] = [];
        for (const [j, start] of nodes.entries()) {
          const end = at(nodes, (j + 1) % nodes.length);
          turn(at(ring, (j + ring.length - 1) % ring.length), start.point, end.point);
          const edge = { a: start.point, b: end.point, start, end, bit, ring };
          edges.push(edge);
          path.push(edge);
        }
        rings.push(path);
      }
  }
  visitContourPairs(edges, (i, j) => cut(at(edges, i), at(edges, j)));

  const starts: Vertex[] = [];
  function keep(u: Vertex, v: Vertex, bit: bigint, others: bigint) {
    const left = inside(others | bit);
    if (left === inside(others)) return;
    const start = left ? u : v;
    const end = left ? v : u;
    if (start.next || end.incoming) throw general;
    start.next = end;
    end.incoming = true;
    starts.push(start);
  }
  for (const path of rings) {
    // At an ordinary crossing exactly one other operand changes membership.
    const first = at(path, 0);
    let mask = 0n;
    for (const e of edges) if (e.bit !== first.bit && crosses(e.a, e.b, first.a)) mask ^= e.bit;
    const initial = mask;
    for (const { start, end, bit, cut } of path) {
      if (cut) {
        keep(start, cut.node, bit, mask);
        mask ^= cut.toggle;
      }
      keep(cut?.node ?? start, end, bit, mask);
    }
    if (mask !== initial) throw general;
  }
  const loops: Loop<Pair>[] = [];
  for (const start of starts) {
    if (start.visited) continue;
    const vertices: Pair[] = [];
    let node = start;
    do {
      if (node.visited || !node.next) throw general;
      node.visited = true;
      vertices.push(node.point);
      node = node.next;
    } while (node !== start);
    loops.push({ vertices, probe: start.point, hole: isHole(vertices, compare, turn) });
  }
  return group(loops, crosses, (p) => p);
}

export function clipSimple(inputs: Region[], inside: Membership) {
  try {
    return simple(inputs, inside);
  } catch (error) {
    if (error !== general) throw error;
    return null;
  }
}
