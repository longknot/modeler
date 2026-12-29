// Inputs are disjoint simple contours per operand, oriented with material on
// the left. All distances and tolerances here are for the small demo scene.
const EPS = 1e-9;
const sub = ([x, y], [a, b]) => [x - a, y - b];
const cross = ([x, y], [a, b]) => x * b - y * a;
const dot = ([x, y], [a, b]) => x * a + y * b;
const length = ([x, y]) => Math.hypot(x, y);
const lerp = ([x, y], [a, b], u) => [x + (a - x) * u, y + (b - y) * u];
const next = (ring, i) => ring[(i + 1) % ring.length];
export const area = (ring) => ring.reduce((s, p, i) => s + cross(p, next(ring, i)), 0) / 2;
export const perimeter = (ring) => ring.reduce((s, p, i) => s + length(sub(next(ring, i), p)), 0);
export const unit = (v) => {
  const d = length(v);
  if (d < EPS) throw Error('Degenerate edge');
  return [v[0] / d, v[1] / d];
};
export function transform(rings, { x, y, angle, scale }) {
  const c = Math.cos((angle * Math.PI) / 180) * scale;
  const s = Math.sin((angle * Math.PI) / 180) * scale;
  return rings.map((r) => r.map(([a, b]) => [x + c * a - s * b, y + s * a + c * b]));
}
export function inside(rings, [x, y]) {
  let w = 0;
  for (const ring of rings)
    for (let i = 0; i < ring.length; i++) {
      const [a, b] = ring[i];
      const [c, d] = next(ring, i);
      if (b > y !== d > y && a + ((c - a) * (y - b)) / (d - b) > x) w += d > b ? 1 : -1;
    }
  return w !== 0;
}
function edges(rings) {
  return rings.flatMap((r) =>
    r.map((a, i) => {
      const b = next(r, i);
      const v = sub(b, a);
      return { a, b, v, len: length(v), cuts: [0, 1] };
    }),
  );
}
function split(a, b) {
  const r = sub(b.a, a.a);
  const det = cross(a.v, b.v);
  if (Math.abs(det) > 1e-12 * a.len * b.len) {
    const u = cross(r, b.v) / det;
    const v = cross(r, a.v) / det;
    if (u >= -EPS && u <= 1 + EPS && v >= -EPS && v <= 1 + EPS) {
      a.cuts.push(Math.max(0, Math.min(1, u)));
      b.cuts.push(Math.max(0, Math.min(1, v)));
    }
  } else if (Math.abs(cross(r, a.v)) < EPS * a.len) {
    for (const [e, f] of [
      [a, b],
      [b, a],
    ])
      for (const p of [f.a, f.b]) {
        const u = dot(sub(p, e.a), e.v) / (e.len * e.len);
        if (u > 0 && u < 1) e.cuts.push(u);
      }
  }
}
const operations = {
  intersection: (a, b) => a && b,
  union: (a, b) => a || b,
  difference: (a, b) => a && !b,
};
function trace(segments) {
  const outgoing = new Map();
  for (const [a, b] of segments) {
    if (outgoing.has(a))
      return { loops: [], issue: 'Contours touch at a point. Separate them slightly to extrude.' };
    outgoing.set(a, b);
  }
  const loops = [];
  while (outgoing.size) {
    const start = outgoing.keys().next().value;
    let p = start;
    const ring = [];
    do {
      if (!outgoing.has(p)) throw Error('Unclosed boundary near a contact');
      ring.push(p.p);
      const q = outgoing.get(p);
      outgoing.delete(p);
      p = q;
    } while (p !== start);
    if (Math.abs(area(ring)) < 1e-10) throw Error('Region below contour tolerance');
    // Give every loop a repeatable seam independent of operand traversal.
    let first = 0;
    for (let i = 1; i < ring.length; i++) {
      const [x, y] = sub(ring[i], ring[first]);
      if (x < -EPS || (Math.abs(x) <= EPS && y < 0)) first = i;
    }
    loops.push([...ring.slice(first), ...ring.slice(0, first)]);
  }
  loops.sort(
    (a, b) => Math.abs(area(b)) - Math.abs(area(a)) || a[0][0] - b[0][0] || a[0][1] - b[0][1],
  );
  return { loops, issue: null };
}
export function combine(A, B, op) {
  const ea = edges(A);
  const eb = edges(B);
  for (const a of ea) for (const b of eb) split(a, b);
  const nodes = [];
  const spans = new Map();
  function node(p) {
    let n = nodes.find((q) => Math.abs(p[0] - q.p[0]) < EPS && Math.abs(p[1] - q.p[1]) < EPS);
    if (!n) {
      n = { p, id: nodes.length, mask: 0, states: new Set(), shared: false };
      nodes.push(n);
    }
    return n;
  }
  // Index undirected subsegments once, including exact coincident intervals.
  for (const [i, list] of [ea, eb].entries())
    for (const e of list) {
      e.cuts.sort((a, b) => a - b);
      let u = node(e.a);
      for (const t of e.cuts.slice(1)) {
        const v = node(lerp(e.a, e.b, t));
        if (u === v) continue;
        const key = u.id < v.id ? [u.id, v.id].join() : [v.id, u.id].join();
        const span = spans.get(key) ?? { u, v, sign: [0, 0] };
        span.sign[i] = u === span.u ? 1 : -1;
        spans.set(key, span);
        u.mask |= 1 << i;
        v.mask |= 1 << i;
        if (i === 0) u.tangent = unit(e.v);
        u = v;
      }
    }
  const segments = [];
  const shared = [];
  const accept = operations[op];
  for (const { u, v, sign } of spans.values()) {
    const mid = lerp(u.p, v.p, 0.5);
    // A cut edge has constant occupancy on either side. Use orientation
    // on a boundary and a midpoint winding test everywhere else.
    const sides = [A, B].map((rings, i) => {
      if (sign[i]) return [sign[i] > 0, sign[i] < 0];
      const state = inside(rings, mid);
      if (i === 1) {
        u.states.add(state);
        v.states.add(state);
      }
      return [state, state];
    });
    if (sign[0] && sign[1]) {
      u.shared = true;
      v.shared = true;
      shared.push([u.p, v.p]);
    }
    const left = accept(sides[0][0], sides[1][0]);
    const right = accept(sides[0][1], sides[1][1]);
    if (left !== right) segments.push(left ? [u, v] : [v, u]);
  }
  const hits = nodes
    .filter((n) => n.mask === 3 && !n.shared)
    .map((n) => ({
      p: n.p,
      tangent: n.tangent,
      kind: n.states.size === 2 ? 'crossing' : 'touch',
    }));
  return { ...trace(segments), hits, shared, segments: segments.map(([u, v]) => [u.p, v.p]) };
}
// Half-open intervals avoid placing a second site at the seam.
export function sample(loop, count) {
  const step = perimeter(loop) / count;
  let i = 0;
  let base = 0;
  return Array.from({ length: count }, (_, j) => {
    const d = step * j;
    while (i + 1 < loop.length && base + length(sub(next(loop, i), loop[i])) <= d + 1e-12) {
      base += length(sub(next(loop, i), loop[i]));
      i++;
    }
    const a = loop[i];
    const b = next(loop, i);
    const v = sub(b, a);
    return { p: lerp(a, b, Math.max(0, d - base) / length(v)), tangent: unit(v) };
  });
}
