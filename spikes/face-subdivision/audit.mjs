import { compare, exact, intersection, turn } from '../../src/geometry/clipping/rational.ts';
import { auditIndex } from './audit-index.mjs';
import { addFraction } from './sum.mjs';
const key = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);
const insist = (ok, message) => {
  if (!ok) throw Error(message);
};
const pairs = (ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]);
const between = (a, b, p) => compare(a, p) * compare(b, p) <= 0 && !turn(a, b, p);
const twice = (a, b, c) => [
  a.x * (b.y * c.w - c.y * b.w) + b.x * (c.y * a.w - a.y * c.w) + c.x * (a.y * b.w - b.y * a.w),
  a.w * b.w * c.w,
];
// Separate from triangulation. Use exact coordinates throughout the audit.
// Recompute the portion of every input line inside the triangle directly
// against the three half-planes, independent of the subdivision index.
export function audit(source, cuts, mesh, options) {
  return auditExact(
    source.map(exact),
    cuts.map((edge) => edge.map(exact)),
    mesh,
    options,
  );
}

export function auditExact(
  corners,
  cuts,
  { points, edges, triangles, faces },
  { indexed = false } = {},
) {
  const orientation = turn(...corners);
  const sides = pairs(corners);
  const inside = (p) => sides.every(([a, b]) => orientation * turn(a, b, p) >= 0);
  insist(points.every(inside), 'exterior vertex');
  const mandatory = new Map(edges.map((e) => [key(e.a, e.b), e]));
  const covered = new Set();
  function chain(u, v, kind) {
    const events = [u, v];
    for (const [a, b] of sides) {
      if (turn(a, b, u) * turn(a, b, v) < 0) events.push(intersection(u, v, a, b));
    }
    const clipped = events.filter(inside).sort(compare);
    if (!clipped.length || !compare(clipped[0], clipped.at(-1))) return;
    const ids = points
      .map((p, i) => i)
      .filter((i) => between(clipped[0], clipped.at(-1), points[i]));
    ids.sort((i, j) => compare(points[i], points[j]));
    insist(
      ids.length >= 2 &&
        !compare(points[ids[0]], clipped[0]) &&
        !compare(points[ids.at(-1)], clipped.at(-1)),
      'endpoint coverage',
    );
    for (let j = 1; j < ids.length; j++) {
      const k = key(ids[j - 1], ids[j]);
      insist(mandatory.get(k)?.[kind], 'constraint coverage');
      covered.add(k);
    }
  }
  for (const [u, v] of sides) chain(u, v, 'boundary');
  for (const [u, v] of cuts) chain(u, v, 'cut');
  insist(covered.size === edges.length, 'extraneous constraints');

  const uses = new Map();
  let sum = 0n;
  let den = 1n;
  for (const t of triangles) {
    const [a, b, c] = t.map((i) => points[i]);
    const [n, d] = twice(a, b, c);
    insist(n > 0n, 'wrong orientation');
    [sum, den] = addFraction([sum, den], [n, d]);
    for (const [i, j] of pairs(t)) {
      const k = key(i, j);
      const entry = uses.get(k) ?? { i, j, count: 0, net: 0 };
      entry.count++;
      entry.net += i < j ? 1 : -1;
      uses.set(k, entry);
    }
  }
  const [n, d] = twice(...corners);
  insist(sum * d === BigInt(orientation) * n * den, 'exact area mismatch');
  for (const k of mandatory.keys()) insist(uses.has(k), 'missing mandatory edge');
  const segments = [...uses.values()];
  // The contour index assumes at most 8192 entries. Keep the independent
  // exhaustive path for larger meshes and for verification.
  const index = indexed && segments.length <= 8192 ? auditIndex(points) : null;
  const query = (ids) => (index ? index.query(ids) : points.keys());
  for (const { i, j, count, net } of segments) {
    const rim = mandatory.get(key(i, j))?.boundary;
    insist(rim ? count === 1 : count === 2 && net === 0, 'edge incidence');
    const a = points[i];
    const b = points[j];
    for (const k of query([i, j]))
      if (k !== i && k !== j) insist(!between(a, b, points[k]), 'unsplit edge');
  }
  function checkPair(first, second) {
    const { i, j } = segments[first];
    const { i: k, j: l } = segments[second];
    const a = points[i];
    const b = points[j];
    const c = points[k];
    const e = points[l];
    if (turn(a, b, c) * turn(a, b, e) < 0)
      insist(turn(c, e, a) * turn(c, e, b) >= 0, 'crossing triangles');
  }
  if (index) index.pairs(segments, checkPair);
  else for (let i = 0; i < segments.length; i++) for (let j = 0; j < i; j++) checkPair(j, i);
  // Proper edge crossings, T-junctions and duplicate oriented edges were
  // excluded above. Also reject a triangle strictly inside another triangle.
  for (const t of triangles) {
    const boundary = pairs(t.map((i) => points[i]));
    for (const k of query(t))
      insist(!boundary.every(([a, b]) => turn(a, b, points[k]) > 0), 'overlapping interiors');
  }
  insist(points.length - uses.size + triangles.length === 1, 'disk Euler characteristic');
  for (const { rings, triangles: local } of faces) {
    const border = new Set(rings.flatMap((ring) => pairs(ring).map(([a, b]) => key(a, b))));
    for (const t of local)
      for (const [a, b] of pairs(t)) {
        const k = key(a, b);
        if (mandatory.has(k)) insist(border.delete(k), 'internal seam');
      }
    insist(!border.size, 'missing face boundary');
  }
  return {
    retries: faces.filter((f) => f.retried).length,
    restored: faces.reduce((s, f) => s + f.restored, 0),
    area: Number(sum) / Number(den) / 2,
  };
}
