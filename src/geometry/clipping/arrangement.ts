import { visitContourPairs } from '../contour-index.js';
import {
  type Pair,
  type Point,
  binary64,
  compare,
  crosses,
  exact,
  intersection,
  midpoint,
  turn,
} from './rational.js';
import { type Loop, type Membership, type Region, at, group, isHole } from './regions.js';

interface Vertex extends Point {
  id: number;
  rays: Ray[];
}
interface Segment {
  a: Pair;
  b: Pair;
  from: Vertex;
  to: Vertex;
  ring: Pair[];
  bit: bigint;
  cuts?: Set<Vertex>;
}

// Index small blocks in pairs to respect the contour index's 8192-edge
// bound even when individual operands are each near the profile limit.
function pairs(edges: Segment[], visit: (a: Segment, b: Segment) => void) {
  function block(items: Segment[], boundary?: number) {
    visitContourPairs(items, (i, j) => {
      if (boundary === undefined || (i < boundary && j >= boundary))
        visit(at(items, i), at(items, j));
    });
  }
  if (edges.length <= 8192) return block(edges);
  for (let i = 0; i < edges.length; i += 4096) {
    const left = edges.slice(i, i + 4096);
    block(left);
    for (let j = i + 4096; j < edges.length; j += 4096)
      block(left.concat(edges.slice(j, j + 4096)), left.length);
  }
}

function subdivide(inputs: Region[]) {
  const vertices = new Map<string, Vertex>();
  function intern(p: Point) {
    const key = `${p.x}/${p.y}/${p.w}`;
    let v = vertices.get(key);
    if (!v) {
      v = { ...p, id: vertices.size, rays: [] };
      vertices.set(key, v);
    }
    return v;
  }
  const edges: Segment[] = [];
  for (const [i, region] of inputs.entries()) {
    const bit = 1n << BigInt(i);
    for (const poly of region)
      for (const ring of poly) {
        const points = ring.map((p) => intern(exact(p)));
        for (const [j, from] of points.entries()) {
          const next = (j + 1) % points.length;
          edges.push({ from, to: at(points, next), a: at(ring, j), b: at(ring, next), ring, bit });
        }
      }
  }

  let cuts = 0;
  function insert(edge: Segment, p: Vertex) {
    const { from, to } = edge;
    if (compare(from, p) * compare(to, p) >= 0) return;
    edge.cuts ??= new Set();
    if (edge.cuts.has(p)) return;
    if (++cuts > 250000) throw Error('Boolean subdivision exceeds 250000 interior splits');
    edge.cuts.add(p);
  }
  pairs(edges, (e, f) => {
    if (e.ring === f.ring) return;
    const { from: a, to: b } = e;
    const { from: c, to: d } = f;
    const ac = turn(a, b, c);
    const ad = turn(a, b, d);
    if (ac * ad > 0) return;
    const ca = turn(c, d, a);
    const cb = turn(c, d, b);
    if (ca * cb > 0) return;
    if (ac && ad && ca && cb) {
      const joint = intern(intersection(a, b, c, d));
      insert(e, joint);
      insert(f, joint);
    } else {
      // Endpoint contacts and collinear overlaps use the existing vertices.
      if (!ac) insert(e, c);
      if (!ad) insert(e, d);
      if (!ca) insert(f, a);
      if (!cb) insert(f, b);
    }
  });
  return { edges, vertices };
}

class Ray {
  twin: Ray;
  own = 0n;
  left?: bigint;
  index = 0;
  keep = false;
  visited = false;

  constructor(
    readonly origin: Vertex,
    dest: Vertex,
    reverse?: Ray,
  ) {
    this.twin = reverse ?? new Ray(dest, origin, this);
    origin.rays.push(this);
  }

  neighbor(delta: number) {
    const rays = this.origin.rays;
    return at(rays, (this.index + delta + rays.length) % rays.length);
  }

  // Crossing a fragment toggles every operand incident on either side.
  across(mask: bigint) {
    return mask ^ (this.own | this.twin.own);
  }
}

function arrange(edges: Segment[], vertices: Map<string, Vertex>) {
  const fragments = new Map<number, Ray>();
  function link(from: Vertex, to: Vertex, bit: bigint) {
    const key = Math.min(from.id, to.id) * vertices.size + Math.max(from.id, to.id);
    let ray = fragments.get(key);
    if (!ray) {
      ray = new Ray(from, to);
      fragments.set(key, ray);
    }
    const directed = ray.origin === from ? ray : ray.twin;
    directed.own |= bit;
  }
  for (const e of edges) {
    let v = e.from;
    if (e.cuts) {
      const direction = compare(e.to, e.from);
      for (const p of [...e.cuts].sort((a, b) => direction * compare(a, b))) {
        link(v, p, e.bit);
        v = p;
      }
    }
    link(v, e.to, e.bit);
  }
  for (const v of vertices.values()) {
    function half(b: Point) {
      const y = b.y * v.w - v.y * b.w;
      return Number(y < 0n || (y === 0n && compare(b, v) < 0));
    }
    if (v.rays.length > 2)
      v.rays.sort((a, b) => {
        const p = a.twin.origin;
        const q = b.twin.origin;
        return half(p) - half(q) || turn(v, q, p);
      });
    v.rays.forEach((ray, i) => {
      ray.index = i;
    });
  }
  return fragments.values();
}

function boundaries(edges: Segment[], fragments: Iterable<Ray>, inside: Membership) {
  const work: Ray[] = [];
  const kept: Ray[] = [];
  function label(r: Ray, left: bigint) {
    if (r.left === undefined) {
      if ((left & (r.own | r.twin.own)) !== r.own) throw Error('Inconsistent Boolean sides');
      r.left = left;
      work.push(r);
    } else if (r.left !== left) throw Error('Inconsistent Boolean cycle');
  }
  for (const ray of fragments) {
    if (ray.left === undefined) {
      // One ray query per connected component. The midpoint lies on no
      // other boundary except coincident fragments, whose sides are known.
      const probe = midpoint(ray.origin, ray.twin.origin);
      let mask = ray.own;
      for (const e of edges)
        if (!(e.bit & (ray.own | ray.twin.own)) && crosses(e.from, e.to, probe)) mask ^= e.bit;
      label(ray, mask);
      for (let r = work.pop(); r; r = work.pop()) {
        if (r.left === undefined) throw Error('Missing face label');
        label(r.twin, r.across(r.left));
        const next = r.neighbor(1);
        label(next, next.across(r.left));
      }
    }
    if (ray.left === undefined || ray.twin.left === undefined) throw Error('Missing face label');
    const left = inside(ray.left);
    if (left === inside(ray.twin.left)) continue;
    const boundary = left ? ray : ray.twin;
    boundary.keep = true;
    kept.push(boundary);
  }
  return kept;
}

function loops(kept: Ray[]) {
  const result: Loop<Point>[] = [];
  for (const first of kept) {
    if (first.visited) continue;
    const path: Vertex[] = [];
    const seen = new Map<Vertex, number>();
    let ray = first;
    do {
      if (ray.visited) throw Error('Repeated Boolean boundary');
      ray.visited = true;
      seen.set(ray.origin, path.length);
      path.push(ray.origin);
      const start = seen.get(ray.twin.origin);
      if (start !== undefined) {
        // Split a walk at a repeated vertex, e.g. a hole touching its shell.
        const ring = path.splice(start);
        for (const v of ring) seen.delete(v);
        const probe = midpoint(at(ring, 0), at(ring, 1));
        const n = ring.length;
        const vertices = ring.filter(
          (v, i) => turn(at(ring, (i + n - 1) % n), v, at(ring, (i + 1) % n)) !== 0,
        );
        result.push({ vertices, probe, hole: isHole(vertices, compare, turn) });
      }
      // Follow the face on the left through the first clockwise exit.
      const incoming = ray.twin;
      ray = incoming.neighbor(-1);
      while (!ray.keep) {
        if (ray === incoming) throw Error('Open Boolean boundary');
        ray = ray.neighbor(-1);
      }
    } while (ray !== first);
    if (path.length) throw Error('Unclosed Boolean ring');
  }
  return result;
}

export function clipArrangement(inputs: Region[], inside: Membership) {
  const { edges, vertices } = subdivide(inputs);
  const fragments = arrange(edges, vertices);
  return group(loops(boundaries(edges, fragments, inside)), crosses, binary64);
}
