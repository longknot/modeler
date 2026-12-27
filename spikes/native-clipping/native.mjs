// Private adapter for Modeler's classified MultiPolygons. All inputs have
// filled material on the left. Each call computes one operation in the DAG.
import { visitContourPairs } from '../../src/geometry/contour-index.ts';
import { cmp, coordinates, mid, orient, sign, split } from './exact.mjs';

function collect(inputs, space) {
  const edges = [];
  for (const [i, polygons] of inputs.entries()) {
    const bit = 1n << BigInt(i);
    for (const poly of polygons)
      for (const ring of poly) {
        const vs = ring.map(space.input);
        for (let j = 0; j < vs.length; j++) {
          const a0 = vs[j];
          const b0 = vs[(j + 1) % vs.length];
          if (a0 === b0) continue; // includes duplicate closing point of a nested result
          edges.push({
            a: a0.p,
            b: b0.p,
            a0,
            b0,
            dx: b0.x - a0.x,
            dy: b0.y - a0.y,
            ring,
            bit,
            cuts: null,
          });
        }
      }
  }
  return edges;
}

function subdivide(edges, space) {
  let cuts = 0;
  function add(e, v) {
    if (!e.cuts) e.cuts = new Set();
    if (e.cuts.has(v)) return;
    if (++cuts > 250000) throw Error('Spike split budget exceeded');
    e.cuts.add(v);
  }
  function visit(a, b) {
    if (a.ring === b.ring) return;
    split(a, b, space.node, add);
  }
  // The production index is bounded at 8192 per invocation. Larger
  // combined inputs use each unordered block pair exactly once.
  if (edges.length <= 8192) visitContourPairs(edges, (i, j) => visit(edges[i], edges[j]));
  else
    for (let i = 0; i < edges.length; i += 4096) {
      const first = edges.slice(i, i + 4096);
      visitContourPairs(first, (a, b) => visit(first[a], first[b]));
      for (let j = i + 4096; j < edges.length; j += 4096) {
        const both = first.concat(edges.slice(j, j + 4096));
        visitContourPairs(both, (a, b) => {
          if (a < first.length && b >= first.length) visit(both[a], both[b]);
        });
      }
    }

  const parts = new Map();
  function link(a, b, bit) {
    const key = Math.min(a.id, b.id) * space.nodes.size + Math.max(a.id, b.id);
    let half = parts.get(key);
    if (!half) {
      half = { at: a, own: 0n };
      half.twin = { at: b, own: 0n, twin: half };
      a.out.push(half);
      b.out.push(half.twin);
      parts.set(key, half);
    }
    const directed = half.at === a ? half : half.twin;
    directed.own |= bit;
  }
  for (const e of edges) {
    let v = e.a0;
    if (e.cuts) {
      const dir = cmp(e.b0, e.a0);
      for (const p of [...e.cuts].sort((a, b) => dir * cmp(a, b))) {
        link(v, p, e.bit);
        v = p;
      }
    }
    link(v, e.b0, e.bit);
  }
  return parts;
}

// Half-open ray test on rational coordinates. The ray originates on a
// fragment, so skip the incident operands whose sides are already known.
function crosses(a, b, p) {
  const up = b.y * p.w > p.y * b.w;
  if (a.y * p.w > p.y * a.w === up) return false;
  return up ? orient(a, b, p) > 0n : orient(a, b, p) < 0n;
}
function seed(edge, edges) {
  const p = mid(edge.at, edge.twin.at);
  const known = edge.own | edge.twin.own;
  let mask = edge.own;
  for (const e of edges) if (!(known & e.bit) && crosses(e.a0, e.b0, p)) mask ^= e.bit;
  return mask;
}

function orderRays(node) {
  const { out } = node;
  if (out.length > 2) {
    // Exact polar order, starting at positive X. No angle or epsilon.
    for (const ray of out) {
      const b = ray.twin.at;
      ray.lower =
        b.y * node.w < node.y * b.w || (b.y * node.w === node.y * b.w && cmp(b, node) < 0);
    }
    out.sort(
      (a, b) => Number(a.lower) - Number(b.lower) || sign(orient(node, b.twin.at, a.twin.at)),
    );
  }
  for (let i = 0; i < out.length; i++) {
    out[i].ccw = out[(i + 1) % out.length];
    out[i].cw = out[(i + out.length - 1) % out.length];
  }
}

function label(parts, edges, inside) {
  const kept = [];
  const stack = [];
  function set(e, left) {
    if (e.left === undefined) {
      if ((left & (e.own | e.twin.own)) !== e.own) throw Error('Inconsistent incident sides');
      e.left = left;
      stack.push(e);
    } else if (e.left !== left) throw Error('Inconsistent face cycle');
  }
  for (const e of parts.values()) {
    if (e.left === undefined) {
      // Only one membership query per connected component. Propagate
      // around vertices and across twin edges by toggling incident bits.
      set(e, seed(e, edges));
      while (stack.length) {
        const r = stack.pop();
        set(r.twin, r.left ^ (r.own | r.twin.own));
        set(r.ccw, r.left ^ (r.ccw.own | r.ccw.twin.own));
      }
    }
    const l = inside(e.left);
    const r = inside(e.twin.left);
    if (l === r) continue;
    const boundary = l ? e : e.twin;
    boundary.keep = true;
    kept.push(boundary);
  }
  return kept;
}

function ringOf(path) {
  const probe = mid(path[0], path[1]);
  const ring = path.filter(
    (v, i) =>
      orient(path[(i + path.length - 1) % path.length], v, path[(i + 1) % path.length]) !== 0n,
  );
  if (ring.length < 3) throw Error('Degenerate boundary');
  let first = 0;
  for (let i = 1; i < ring.length; i++) if (cmp(ring[i], ring[first]) < 0) first = i;
  const points = ring.slice(first).concat(ring.slice(0, first));
  return { probe, points, hole: orient(points.at(-1), points[0], points[1]) < 0n };
}
function loops(kept) {
  const rings = [];
  for (const start of kept) {
    if (start.used) continue;
    let e = start;
    const path = [];
    const index = new Map();
    do {
      if (e.used) throw Error('Boundary branch reused');
      e.used = true;
      index.set(e.at, path.length);
      path.push(e.at);
      const end = e.twin.at;
      // Split a walk at every return to a point, including tangent holes.
      if (index.has(end)) {
        const loop = path.splice(index.get(end));
        for (const v of loop) index.delete(v);
        rings.push(ringOf(loop));
      }
      let next = e.twin.cw;
      while (!next.keep) {
        if (next === e.twin) throw Error('Unclosed boundary');
        next = next.cw;
      }
      e = next;
    } while (e !== start);
    if (path.length) throw Error('Incomplete boundary');
  }
  return rings;
}

function contains(ring, p) {
  let inside = false;
  for (let i = 0, j = ring.points.length - 1; i < ring.points.length; j = i++)
    if (crosses(ring.points[j], ring.points[i], p)) inside = !inside;
  return inside;
}
function order(a, b) {
  for (let i = 0; i < Math.min(a.points.length, b.points.length); i++) {
    const c = cmp(a.points[i], b.points[i]);
    if (c) return c;
  }
  return a.points.length - b.points.length;
}
function group(rings, space) {
  const polys = rings
    .filter((r) => !r.hole)
    .sort(order)
    .map((r) => [r]);
  for (const hole of rings.filter((r) => r.hole).sort(order)) {
    let parent;
    // Use an interior point of a split edge, never a shared vertex.
    for (const poly of polys)
      if (contains(poly[0], hole.probe) && (!parent || contains(parent[0], poly[0].probe)))
        parent = poly;
    if (!parent) throw Error('Orphan hole');
    parent.push(hole);
  }
  return polys.map((poly) =>
    poly.map((r) => {
      const points = r.points.map(space.output);
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        if (a[0] === b[0] && a[1] === b[1]) throw Error('Boundary collapses at binary64 output');
      }
      return [...points, points[0]];
    }),
  );
}

export function clip(op, ...inputs) {
  const space = coordinates(inputs);
  const edges = collect(inputs, space);
  const parts = subdivide(edges, space);
  for (const v of space.nodes.values()) orderRays(v);
  const all = (1n << BigInt(inputs.length)) - 1n;
  const test = {
    union: (m) => m !== 0n,
    intersection: (m) => m === all,
    difference: (m) => m === 1n,
    xor: (m) => {
      let value = false;
      for (let k = m; k; k &= k - 1n) value = !value;
      return value;
    },
  }[op];
  return group(loops(label(parts, edges, test)), space);
}

export default Object.fromEntries(
  ['union', 'intersection', 'difference', 'xor'].map((op) => [
    op,
    (...inputs) => clip(op, ...inputs),
  ]),
);
