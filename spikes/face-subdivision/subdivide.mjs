import earcut from 'earcut';
import {
  binary64,
  compare,
  crosses,
  exact,
  intersection,
  midpoint,
  turn,
} from '../../src/geometry/clipping/rational.ts';
import { isHole } from '../../src/geometry/clipping/regions.ts';
import { visitContourPairs } from '../../src/geometry/contour-index.ts';

const id = (p) => `${p.x}/${p.y}/${p.w}`;
const edgeKey = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);

// The input is a triangle and independent segments, rather than filled rings.
// Intersect all segments, including the rim, before discarding exterior pieces.
function split(corners, cuts, boundaryPoints) {
  if (corners.length !== 3) throw Error('expected triangle');
  const orientation = turn(...corners);
  if (!orientation) throw Error('degenerate triangle');
  const sides = corners.map((a, i) => [a, corners[(i + 1) % 3]]);
  const inside = (p) =>
    corners.every((a, i) => orientation * turn(a, corners[(i + 1) % 3], p) >= 0);
  return graph(sides, cuts, boundaryPoints, inside);
}

// A complete plane has no clipping rim. Keep every bounded cell and
// let its source triangles determine which parts of the plane are filled.
export function planeGraph(lines, points = []) {
  return graph(lines, [], points, () => true);
}

function graph(sides, cuts, boundaryPoints, inside) {
  const registry = new Map();
  function intern(p) {
    const key = id(p);
    if (!registry.has(key)) registry.set(key, p);
    return registry.get(key);
  }
  const segments = [...sides, ...cuts].map(([a, b], i) => {
    const u = intern(a);
    const v = intern(b);
    if (u === v) throw Error('zero length cut');
    return {
      a: binary64(u),
      b: binary64(v),
      u,
      v,
      boundary: i < sides.length,
      nodes: new Set([u, v]),
    };
  });
  function insert(e, p) {
    if (compare(e.u, p) * compare(e.v, p) <= 0) e.nodes.add(p);
  }
  // A seam can meet a neighbouring face at only one point. Include that
  // point in the rim, without inventing a zero-length cutting segment.
  const rim = segments.slice(0, sides.length);
  for (const point of boundaryPoints) {
    const p = intern(point);
    for (const side of rim) {
      if (!turn(side.u, side.v, p)) insert(side, p);
    }
  }
  if (segments.length > 8192) throw Error('contour index limit');
  visitContourPairs(segments, (i, j) => {
    const e = segments[i];
    const f = segments[j];
    const { u: a, v: b } = e;
    const { u: c, v: d } = f;
    const x = turn(a, b, c);
    const y = turn(a, b, d);
    const z = turn(c, d, a);
    const w = turn(c, d, b);
    if (x * y > 0 || z * w > 0) return;
    if (x && y && z && w) {
      const p = intern(intersection(a, b, c, d));
      e.nodes.add(p);
      f.nodes.add(p);
    } else {
      if (!x) insert(e, c);
      if (!y) insert(e, d);
      if (!z) insert(f, a);
      if (!w) insert(f, b);
    }
  });
  const points = [...registry.values()].filter(inside).sort(compare);
  const index = new Map(points.map((p, i) => [p, i]));
  const map = new Map();
  for (const { nodes, boundary } of segments) {
    const chain = [...nodes]
      .filter((p) => index.has(p))
      .map((p) => index.get(p))
      .sort((a, b) => a - b);
    for (let i = 1; i < chain.length; i++) {
      const a = chain[i - 1];
      const b = chain[i];
      const key = edgeKey(a, b);
      const edge = map.get(key) ?? { a, b, boundary: false, cut: false };
      if (boundary) edge.boundary = true;
      else edge.cut = true;
      map.set(key, edge);
    }
  }
  return { points, edges: [...map.values()].sort((e, f) => e.a - f.a || e.b - f.b) };
}

// Walk BOTH sides of every edge. The native Boolean selector normally
// discards walls between two filled cells. Here those walls are the answer.
export function cells(points, edges) {
  const rays = points.map(() => []);
  const halves = [];
  for (const { a, b } of edges) {
    const u = { a, b };
    const v = { a: b, b: a };
    u.twin = v;
    v.twin = u;
    rays[a].push(u);
    rays[b].push(v);
    halves.push(u, v);
  }
  for (const [i, out] of rays.entries()) {
    const p = points[i];
    const half = (q) =>
      Number(q.y * p.w < p.y * q.w || (q.y * p.w === p.y * q.w && compare(q, p) < 0));
    out.sort(
      ({ b: j }, { b: k }) => half(points[j]) - half(points[k]) || turn(p, points[k], points[j]),
    );
    out.forEach((r, j) => {
      r.twin.next = out[(j + out.length - 1) % out.length];
    });
  }
  const shells = [];
  const holes = [];
  for (const start of halves) {
    if (start.used) continue;
    const ring = [];
    let r = start;
    do {
      r.used = true;
      ring.push(r.a);
      r = r.next;
    } while (r !== start);
    if (new Set(ring).size !== ring.length || ring.length < 3)
      throw Error('non-separating cut or touching loop');
    const first = ring.indexOf(Math.min(...ring));
    const canonical = ring.slice(first).concat(ring.slice(0, first));
    const hole = isHole(
      canonical.map((i) => points[i]),
      compare,
      turn,
    );
    if (hole) holes.push(canonical);
    else shells.push([canonical]);
  }
  // A clockwise walk may be the outer rim, or a hole of a disconnected
  // component. Exclude its opposite face using a strict midpoint test.
  function contains(ring, p) {
    let yes = false;
    for (const [j, i] of ring.entries()) {
      const a = points[i];
      const b = points[ring[(j + 1) % ring.length]];
      if (!turn(a, b, p) && compare(a, p) * compare(b, p) <= 0) return false;
      if (crosses(a, b, p)) yes = !yes;
    }
    return yes;
  }
  const probe = (ring) => midpoint(points[ring[0]], points[ring[1]]);
  for (const hole of holes) {
    let owner;
    for (const shell of shells) {
      if (contains(shell[0], probe(hole)) && (!owner || contains(owner[0], probe(shell[0]))))
        owner = shell;
    }
    if (owner) owner.push(hole);
  }
  return shells;
}

// Earcut gets only non-collinear corners. Store each omitted chain as
// a directed edge, then replace the one incident triangle with a fan.
// A single triangle can need restoration on more than one side.
export function triangulate(points, rings, retryWith) {
  try {
    return triangulateRings(points, rings, undefined, retryWith);
  } catch (error) {
    if (
      !retryWith ||
      rings.length !== 1 ||
      rings[0].length > 128 ||
      error.message !== 'Earcut did not preserve the face'
    )
      throw error;
    // Bounded exact fallback for a simple cell with nearly coincident corners.
    const ring = rings[0].slice();
    const triangles = [];
    while (ring.length > 2) {
      const n = ring.length;
      const i = ring.findIndex((v, j) => {
        const ids = [ring[(j + n - 1) % n], v, ring[(j + 1) % n]];
        const xy = ids.map((k) => points[k]);
        return (
          turn(...xy) > 0 &&
          !ring.some(
            (k) => !ids.includes(k) && xy.every((a, h) => turn(a, xy[(h + 1) % 3], points[k]) >= 0),
          )
        );
      });
      if (i < 0) throw error;
      triangles.push([ring[(i + n - 1) % n], ring[i], ring[(i + 1) % n]]);
      ring.splice(i, 1);
    }
    return { rings, triangles, restored: 0, retried: true };
  }
}

function triangulateRings(points, rings, defer, retryWith) {
  const corners = [];
  const holes = [];
  const chains = [];
  for (const ring of rings) {
    if (corners.length) holes.push(corners.length);
    const n = ring.length;
    const keep = ring.map((i, j) => {
      const a = points[ring[(j + n - 1) % n]];
      const b = points[i];
      const c = points[ring[(j + 1) % n]];
      return turn(a, b, c) !== 0 && !defer?.(a, b, c);
    });
    if (keep.filter(Boolean).length < 3) throw Error('Insufficient corners for triangulation');
    for (const [j, i] of ring.entries()) {
      if (!keep[j]) continue;
      corners.push(i);
      const chain = [i];
      let k = (j + 1) % n;
      while (!keep[k]) {
        chain.push(ring[k]);
        k = (k + 1) % n;
      }
      if (chain.length > 1) chains.push([...chain, ring[k]]);
    }
  }
  const origin = points[corners[0]];
  // Subtract the origin before rounding to keep local detail under translation.
  const xy = corners.flatMap((i) => {
    const { x, y, w } = points[i];
    return binary64({
      x: x * origin.w - origin.x * w,
      y: y * origin.w - origin.y * w,
      w: w * origin.w,
    });
  });
  // Earcut can connect aligned holes along a horizontal line and elide
  // their collinear corners. A unit shear changes bridge selection while
  // preserving all exact inputs, vertex IDs, orientation and area.
  const expected = corners.length + 2 * holes.length - 2;
  function attempt(flat) {
    const indices = earcut(flat, holes);
    if (indices.length !== 3 * expected) return null;
    const tris = [];
    for (let i = 0; i < indices.length; i += 3) {
      const t = indices.slice(i, i + 3).map((j) => corners[j]);
      if (turn(...t.map((j) => points[j])) !== 1) return null;
      tris.push(t);
    }
    return tris;
  }
  const direct = attempt(xy);
  const triangles = direct ?? attempt(xy.map((v, i) => (i % 2 ? v + xy[i - 1] : v)));
  if (!triangles && retryWith) return triangulateRings(points, rings, retryWith);
  if (!triangles) throw Error('Earcut did not preserve the face');
  let restored = 0;
  for (const chain of chains) {
    const a = chain[0];
    const b = chain.at(-1);
    const i = triangles.findIndex((t) => t.includes(a) && t[(t.indexOf(a) + 1) % 3] === b);
    if (i < 0) throw Error('missing boundary for restoration');
    const t = triangles[i];
    const opposite = t[(t.indexOf(a) + 2) % 3];
    triangles.splice(i, 1, ...chain.slice(1).map((v, j) => [chain[j], v, opposite]));
    restored += chain.length - 2;
  }
  for (const t of triangles)
    if (turn(...t.map((i) => points[i])) !== 1) throw Error('invalid triangle orientation');
  return { rings, triangles, restored, retried: !!defer || !direct };
}

export function subdivide(source, cuts) {
  return subdivideExact(
    source.map(exact),
    cuts.map((edge) => edge.map(exact)),
  );
}

// Projected edge hits are already reduced homogeneous triples. Preserve
// their identity through splitting. Only the broad phase needs doubles.
export function subdivideExact(source, cuts, defer, boundaryPoints = []) {
  const { points, edges } = split(source, cuts, boundaryPoints);
  const faces = cells(points, edges).map((rings) => triangulate(points, rings, defer));
  return { points, edges, faces, triangles: faces.flatMap((f) => f.triangles) };
}
