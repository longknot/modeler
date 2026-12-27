import { visitContourPairs } from '../../src/geometry/contour-index.ts';

// Experimental geometry for modest model-space coordinates. Quantization
// identifies matching event vertices but retains the first actual coordinate.
const EPS = 1e-10;
const cross = (x, y, u, v) => x * v - y * u;
const dx = (e) => e.b[0] - e.a[0];
const dy = (e) => e.b[1] - e.a[1];
function split(a, b) {
  const x = b.a[0] - a.a[0];
  const y = b.a[1] - a.a[1];
  const det = cross(dx(a), dy(a), dx(b), dy(b));
  if (Math.abs(det) > 1e-13 * Math.hypot(dx(a), dy(a)) * Math.hypot(dx(b), dy(b))) {
    const t = cross(x, y, dx(b), dy(b)) / det;
    const u = cross(x, y, dx(a), dy(a)) / det;
    if (t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS) {
      if (t > EPS && t < 1 - EPS) a.cuts.push(t);
      if (u > EPS && u < 1 - EPS) b.cuts.push(u);
    }
    return;
  }
  if (Math.abs(cross(x, y, dx(a), dy(a))) > EPS * Math.hypot(dx(a), dy(a))) return;
  // Overlaps split at the union of both segments' endpoints.
  function project(e, p) {
    const d = Math.abs(dx(e)) >= Math.abs(dy(e)) ? 0 : 1;
    const t = (p[d] - e.a[d]) / (e.b[d] - e.a[d]);
    if (t > EPS && t < 1 - EPS) e.cuts.push(t);
  }
  project(a, b.a);
  project(a, b.b);
  project(b, a.a);
  project(b, a.b);
}

function fragments(edges) {
  const points = new Map();
  const parts = new Map();
  function point(edge, t) {
    const p =
      t === 0 ? edge.a : t === 1 ? edge.b : [edge.a[0] + t * dx(edge), edge.a[1] + t * dy(edge)];
    const key = `${Math.round(p[0] / EPS)},${Math.round(p[1] / EPS)}`;
    if (!points.has(key)) points.set(key, { p, id: points.size, out: [] });
    return points.get(key);
  }
  for (const e of edges) {
    const cuts = e.cuts.sort((a, b) => a - b);
    let u = point(e, 0);
    for (const t of cuts) {
      const v = point(e, t);
      if (u === v) continue;
      const key = `${Math.min(u.id, v.id)}:${Math.max(u.id, v.id)}`;
      if (!parts.has(key)) parts.set(key, { u, v, left: 0, right: 0 });
      const part = parts.get(key);
      // region() orients all boundaries with the filled side on the left.
      if (u === part.u) part.left |= e.bit;
      else part.right |= e.bit;
      u = v;
    }
  }
  return parts.values();
}

// Horizontal ray queries in pre-counted bands. Only classify the other
// operands. An incident operand's side is known without epsilon offsets.
function membershipIndex(edges, trace) {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const e of edges) {
    min = Math.min(min, e.a[1]);
    max = Math.max(max, e.a[1]);
  }
  let count = Math.ceil(edges.length / 4);
  const band = (y) =>
    Math.max(0, Math.min(count - 1, Math.floor(count * ((y - min) / (max - min)))));
  let offsets;
  for (;;) {
    offsets = new Int32Array(count + 1);
    for (const e of edges) {
      if (!dy(e)) continue;
      e.lo = band(Math.min(e.a[1], e.b[1]));
      e.hi = band(Math.max(e.a[1], e.b[1]));
      offsets[e.lo]++;
      offsets[e.hi + 1]--;
    }
    let active = 0;
    let refs = 0;
    for (let i = 0; i < count; i++) {
      active += offsets[i];
      offsets[i] = refs;
      refs += active;
    }
    offsets[count] = refs;
    if (refs <= 8 * edges.length) break;
    count = Math.ceil(count / 2);
  }
  const slots = new Uint16Array(offsets[count]);
  const cursor = offsets.slice();
  for (const [i, e] of edges.entries()) {
    if (!dy(e)) continue;
    for (let j = e.lo; j <= e.hi; j++) slots[cursor[j]++] = i;
  }
  if (trace) Object.assign(trace, { bands: count, refs: slots.length });
  return (a, b, incident) => {
    const x = (a[0] + b[0]) / 2;
    const y = (a[1] + b[1]) / 2;
    const row = band(y);
    let mask = 0;
    for (let k = offsets[row]; k < offsets[row + 1]; k++) {
      const e = edges[slots[k]];
      if (incident & e.bit || e.a[1] > y === e.b[1] > y) continue;
      if (x < e.a[0] + ((y - e.a[1]) * dx(e)) / dy(e)) mask ^= e.bit;
    }
    return mask;
  };
}

function area(ring) {
  let sum = 0;
  for (let i = 1; i < ring.length; i++) sum += cross(...ring[i - 1], ...ring[i]);
  return sum / 2;
}
function contains(ring, [x, y]) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1];
    const b = ring[i];
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]))
      inside = !inside;
  }
  return inside;
}
function simplify(path) {
  const points = path.filter((b, i) => {
    const a = path[(i + path.length - 1) % path.length];
    const c = path[(i + 1) % path.length];
    const x = b[0] - a[0];
    const y = b[1] - a[1];
    const u = c[0] - b[0];
    const v = c[1] - b[1];
    return Math.abs(cross(x, y, u, v)) > 1e-11 * Math.hypot(x, y) * Math.hypot(u, v);
  });
  if (points.length < 3) throw Error('Collapsed boundary');
  return [...points, points[0]];
}

function assemble(kept) {
  // At a contact, walk the face on the left. Choose the first outgoing
  // edge clockwise from the incoming edge's twin.
  for (const edge of kept) {
    const { u, v } = edge;
    let best = Number.POSITIVE_INFINITY;
    for (const next of v.out) {
      const ax = u.p[0] - v.p[0];
      const ay = u.p[1] - v.p[1];
      const bx = next.v.p[0] - v.p[0];
      const by = next.v.p[1] - v.p[1];
      const angle = Math.atan2(-cross(ax, ay, bx, by), ax * bx + ay * by);
      const turn = angle < 0 ? angle + 2 * Math.PI : angle;
      if (turn < best) {
        best = turn;
        edge.next = next;
      }
    }
    if (!edge.next) throw Error('Open boundary');
  }
  const exteriors = [];
  const holes = [];
  for (const start of kept) {
    if (start.used) continue;
    const path = [];
    const at = new Map();
    let e = start;
    do {
      if (e.used) throw Error('Non-bijective junction');
      e.used = true;
      at.set(e.u, path.length);
      path.push(e.u);
      // A boundary walk can revisit a vertex where a hole meets a shell.
      if (at.has(e.v)) {
        const loop = path.splice(at.get(e.v));
        for (const node of loop) at.delete(node);
        const ring = simplify(loop.map((v) => v.p));
        if (area(ring) > 0) exteriors.push([ring]);
        else holes.push(ring);
      }
      e = e.next;
    } while (e !== start);
    if (path.length) throw Error('Unclosed ring');
  }
  exteriors.sort((a, b) => area(a[0]) - area(b[0]));
  for (const hole of holes) {
    const mid = hole[0].map((x, i) => (x + hole[1][i]) / 2);
    const parent = exteriors.find(([outer]) => contains(outer, mid));
    if (!parent) throw Error('Missing exterior');
    parent.push(hole);
  }
  return exteriors;
}

export function bands(inputs, select, trace) {
  const edges = [];
  for (const [i, polys] of inputs.entries())
    for (const polygon of polys)
      for (const ring of polygon) {
        for (let j = 0; j < ring.length; j++)
          edges.push({ a: ring[j], b: ring[(j + 1) % ring.length], bit: 1 << i, cuts: [1] });
      }
  if (!edges.length) return [];
  if (edges.length > 8192) throw Error('Band prototype supports 8192 source edges total');
  const strategy = visitContourPairs(edges, (i, j) => {
    if (edges[i].bit === edges[j].bit) return;
    if (trace) trace.pairs++;
    split(edges[i], edges[j]);
  });
  if (trace) trace.strategy = strategy;
  const query = membershipIndex(edges, trace);
  const kept = [];
  for (const { u, v, left, right } of fragments(edges)) {
    const common = query(u.p, v.p, left | right);
    const before = common | right;
    const after = common | left;
    const result = select(after, before);
    if (trace) trace.edges.push({ a: u.p, b: v.p, before, after, keep: !!result });
    if (!result) continue;
    const edge = result > 0 ? { u, v } : { u: v, v: u };
    edge.u.out.push(edge);
    kept.push(edge);
  }
  return assemble(kept);
}
