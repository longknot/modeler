import earcut from 'earcut';
export const area = (p) =>
  p.reduce((s, a, i) => {
    const b = p[(i + 1) % p.length];
    return s + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9;
const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
function distance(p, a, b) {
  const x = b[0] - a[0];
  const y = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1)),
  );
  return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y);
}
export function flatten(commands, tolerance) {
  if (!(tolerance > 0 && Number.isFinite(tolerance))) throw Error('Invalid curve tolerance');
  const contours = [];
  let ring = [];
  let current = [0, 0];
  let count = 0;
  const add = (p) => {
    if (!p.every(Number.isFinite)) throw Error('Nonfinite outline');
    if (++count > 100000) throw Error('Outline point limit');
    if (!ring.length || !same(ring.at(-1), p)) ring.push(p);
  };
  const close = () => {
    if (ring.length > 1 && same(ring[0], ring.at(-1))) ring.pop();
    if (ring.length >= 3) contours.push(ring);
    ring = [];
  };
  const curve = (points, depth = 0) => {
    if (points.slice(1, -1).every((p) => distance(p, points[0], points.at(-1)) <= tolerance)) {
      add(points.at(-1));
      return;
    }
    if (depth >= 12) throw Error('Curve tolerance needs more than12 subdivisions');
    const levels = [points];
    while (levels.at(-1).length > 1) {
      const last = levels.at(-1);
      levels.push(last.slice(1).map((p, i) => middle(last[i], p)));
    }
    curve(
      levels.map((l) => l[0]),
      depth + 1,
    );
    curve(levels.map((l) => l.at(-1)).reverse(), depth + 1);
  };
  for (const c of commands) {
    if (c.type === 'M') {
      close();
      current = [c.x, c.y];
      add(current);
    } else if (c.type === 'L') {
      current = [c.x, c.y];
      add(current);
    } else if (c.type === 'Q') {
      curve([current, [c.x1, c.y1], [c.x, c.y]]);
      current = [c.x, c.y];
    } else if (c.type === 'C') {
      curve([current, [c.x1, c.y1], [c.x2, c.y2], [c.x, c.y]]);
      current = [c.x, c.y];
    } else if (c.type === 'Z') close();
    else throw Error(`Unsupported outline command ${c.type}`);
  }
  close();
  return contours;
}
const inside = (p, ring) => {
  let yes = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      yes = !yes;
  }
  return yes;
};
const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export function triangulate(contours) {
  // Reject touching/overlapping boundaries as well as proper crossings.
  const edges = contours.flatMap((r, k) =>
    r.map((a, i) => ({ a, b: r[(i + 1) % r.length], k, i, n: r.length })),
  );
  if (edges.length > 8192) throw Error('Per-glyph segment limit8192');
  for (let i = 0; i < edges.length; i++)
    for (let j = i + 1; j < edges.length; j++) {
      const a = edges[i];
      const b = edges[j];
      if (a.k === b.k && (Math.abs(a.i - b.i) === 1 || Math.abs(a.i - b.i) === a.n - 1)) continue;
      if (
        Math.max(a.a[0], a.b[0]) < Math.min(b.a[0], b.b[0]) ||
        Math.max(b.a[0], b.b[0]) < Math.min(a.a[0], a.b[0]) ||
        Math.max(a.a[1], a.b[1]) < Math.min(b.a[1], b.b[1]) ||
        Math.max(b.a[1], b.b[1]) < Math.min(a.a[1], a.b[1])
      )
        continue;
      const on = (p, q, r) =>
        Math.abs(orient(p, q, r)) < 1e-10 &&
        r[0] >= Math.min(p[0], q[0]) - 1e-10 &&
        r[0] <= Math.max(p[0], q[0]) + 1e-10 &&
        r[1] >= Math.min(p[1], q[1]) - 1e-10 &&
        r[1] <= Math.max(p[1], q[1]) + 1e-10;
      if (
        on(a.a, a.b, b.a) ||
        on(a.a, a.b, b.b) ||
        on(b.a, b.b, a.a) ||
        on(b.a, b.b, a.b) ||
        (orient(a.a, a.b, b.a) * orient(a.a, a.b, b.b) < 0 &&
          orient(b.a, b.b, a.a) * orient(b.a, b.b, a.b) < 0)
      )
        throw Error('Intersecting contours are unsupported');
    }
  const rings = contours
    .map((p) => ({ p, a: area(p), parent: null, w: 0, kind: '' }))
    .sort((a, b) => Math.abs(b.a) - Math.abs(a.a));
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    for (let j = i - 1; j >= 0; j--)
      if (inside(r.p[0], rings[j].p)) {
        r.parent = rings[j];
        break;
      }
    const outside = r.parent?.w ?? 0;
    r.w = outside + Math.sign(r.a);
    r.kind = outside === 0 && r.w !== 0 ? 'outer' : outside !== 0 && r.w === 0 ? 'hole' : '';
    if (r.kind && r.a > 0 !== (r.kind === 'outer')) r.p = [...r.p].reverse();
  }
  const triangles = [];
  let filledArea = 0;
  let holes = 0;
  const boundaries = rings.filter((r) => r.kind);
  for (const outer of rings.filter((r) => r.kind === 'outer')) {
    const group = [
      outer,
      ...rings.filter((r) => {
        if (r.kind !== 'hole') return false;
        let p = r.parent;
        while (p && !p.kind) p = p.parent;
        return p === outer;
      }),
    ];
    const flat = [];
    const starts = [];
    for (const r of group) {
      if (flat.length) starts.push(flat.length / 2);
      flat.push(...r.p.flat());
    }
    const ids = earcut(flat, starts);
    let actual = 0;
    for (let i = 0; i < ids.length; i += 3) {
      let tri = ids.slice(i, i + 3).map((id) => [flat[id * 2], flat[id * 2 + 1]]);
      if (area(tri) < 0) tri = tri.reverse();
      actual += area(tri);
      triangles.push(tri);
    }
    const expected = group.reduce(
      (s, r) => s + (r.kind === 'outer' ? 1 : -1) * Math.abs(area(r.p)),
      0,
    );
    if (Math.abs(actual - expected) > Math.max(1e-9, expected * 1e-5))
      throw Error('Triangulation area mismatch');
    filledArea += expected;
    holes += starts.length;
  }
  return { triangles, boundaries: boundaries.map((r) => r.p), filledArea, holes };
}
export function extrude(triangles, boundaries, depth) {
  const vertices = [];
  const emit = (a, b, c, n) => {
    vertices.push(...a, ...n, ...b, ...n, ...c, ...n);
    if (vertices.length > 3600000) throw Error('Triangle limit200000');
  };
  for (const [a, b, c] of triangles) {
    emit([...a, depth / 2], [...b, depth / 2], [...c, depth / 2], [0, 0, 1]);
    if (depth > 0) emit([...c, -depth / 2], [...b, -depth / 2], [...a, -depth / 2], [0, 0, -1]);
  }
  if (depth > 0)
    for (const r of boundaries)
      for (let i = 0; i < r.length; i++) {
        const a = r[i];
        const b = r[(i + 1) % r.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n = [(b[1] - a[1]) / len, (a[0] - b[0]) / len, 0];
        emit([...a, depth / 2], [...a, -depth / 2], [...b, -depth / 2], n);
        emit([...a, depth / 2], [...b, -depth / 2], [...b, depth / 2], n);
      }
  return new Float32Array(vertices);
}
