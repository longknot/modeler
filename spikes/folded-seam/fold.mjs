import { binary64, exact, turn } from '../../src/geometry/clipping/rational.ts';
import { auditExact } from '../face-subdivision/audit.mjs';
import { subdivideExact } from '../face-subdivision/subdivide.mjs';

const requireThat = (ok, why) => {
  if (!ok) throw Error(why);
};
const abs = (n) => (n < 0n ? -n : n);
function gcd(a, b) {
  let x = abs(a);
  let y = abs(b);
  while (y) [x, y] = [y, x % y];
  return x;
}
// Canonical homogeneous coordinates with positive last component.
function reduce(values) {
  const divisor = values.reduce(gcd, 0n) * (values.at(-1) < 0n ? -1n : 1n);
  return values.map((n) => n / divisor);
}
function point([x, y, z]) {
  const a = exact([x, y]);
  const b = exact([z, 0]);
  return reduce([a.x * b.w, a.y * b.w, b.x * a.w, a.w * b.w]);
}
export function cartesian([x, y, z, w]) {
  return [...binary64({ x, y, w }), binary64({ x: z, y: 0n, w })[0]];
}
function coefficients([a, b, c, h]) {
  // Supporting planes from indexed polyhedra are already exact.
  if (typeof a === 'bigint') {
    requireThat(a || b || c, 'zero plane normal');
    return [a, b, c, h];
  }
  const p = exact([a, b]);
  const q = exact([c, h]);
  const n = [p.x * q.w, p.y * q.w, q.x * p.w];
  requireThat(n.some(Boolean), 'zero plane normal');
  return [...n, q.y * p.w];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const offset = (a, b) => a.slice(0, 3).map((x, i) => x * b[3] - b[i] * a[3]);
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
const normal = (a, b, c) => cross(offset(b, a), offset(c, a));
const key = (a, b) => (a < b ? `${a}/${b}` : `${b}/${a}`);
const cycle = (t) => t.map((a, i) => [a, t[(i + 1) % t.length]]);
function projection(corners) {
  const n = normal(...corners);
  const drop = [0, 1, 2].reduce((i, j) => (abs(n[j]) > abs(n[i]) ? j : i));
  requireThat(n[drop] !== 0n, 'degenerate source face');
  const i = (drop + 1) % 3;
  const j = (drop + 2) % 3;
  const h = dot(n, corners[0]);
  const w = corners[0][3];
  function project(p) {
    const [x, y, d] = reduce([p[i], p[j], p[3]]);
    return { x, y, w: d };
  }
  // Solve the original supporting plane independently to check the lift.
  function lift(p) {
    const v = [0n, 0n, 0n, n[drop] * w * p.w];
    v[i] = p.x * n[drop] * w;
    v[j] = p.y * n[drop] * w;
    v[drop] = h * p.w - w * (n[i] * p.x + n[j] * p.y);
    return reduce(v);
  }
  return { project, lift, axes: 'XYZ'[i] + 'XYZ'[j] };
}

// Build the edge registry once in sorted order. Opposite traversals cannot
// manufacture a second point, and face visit order cannot change vertex IDs.
function intersections(vertices, sources, plane) {
  const coeff = coefficients(plane);
  const sides = vertices.map((p) => dot(p, coeff) - coeff[3] * p[3]);
  const registry = new Map();
  for (const [a, b] of sources.flatMap(cycle))
    registry.set(key(a, b), [Math.min(a, b), Math.max(a, b)]);
  const hits = new Map();
  for (const k of [...registry.keys()].sort()) {
    const [i, j] = registry.get(k);
    const a = sides[i];
    const b = sides[j];
    if (a * b >= 0n) continue;
    const p = reduce(vertices[j].map((x, d) => a * x - b * vertices[i][d]));
    requireThat(dot(p, coeff) === coeff[3] * p[3], 'off-plane intersection');
    hits.set(k, vertices.length);
    vertices.push(p);
  }
  function endpoints(face) {
    const ids = face.filter((i) => sides[i] === 0n);
    requireThat(ids.length < 3, 'coplanar face');
    for (const [a, b] of cycle(face)) {
      const id = hits.get(key(a, b));
      if (id !== undefined) ids.push(id);
    }
    return ids.length === 2 ? ids : [];
  }
  const hit =
    hits.get(key(0, 1)) ??
    (sides[0] === 0n && sides[1] !== 0n ? 0 : sides[1] === 0n && sides[0] !== 0n ? 1 : null);
  return { endpoints, hit, hitsComputed: hits.size, sides, coeff };
}

function splitFace(vertices, source, cut) {
  const { project, lift, axes } = projection(source.map((i) => vertices[i]));
  const local = (ids) => ids.map((id) => project(vertices[id]));
  const corners = local(source);
  const cuts = cut.length ? [local(cut)] : [];
  const mesh = subdivideExact(corners, cuts);
  auditExact(corners, cuts, mesh);
  const ids = mesh.points.map((p) => {
    const lifted = lift(p);
    const id = vertices.findIndex((v) => v.every((x, j) => x === lifted[j]));
    requireThat(id >= 0, 'unregistered lifted vertex');
    return id;
  });
  const winding = turn(...corners);
  const triangles = mesh.triangles.map((indices) => {
    const t = indices.map((i) => ids[i]);
    return winding > 0 ? t : t.reverse();
  });
  return {
    source,
    cut,
    axes,
    triangles,
    points: ids.map((id, i) => ({ id, xy: binary64(mesh.points[i]) })),
  };
}

// Shared with the closed tetrahedron experiment.
export {
  bits,
  cross,
  cycle,
  dot,
  gcd,
  intersections,
  key,
  normal,
  offset,
  point,
  projection,
  splitFace,
};

// Recover the crease from emitted triangle edges rather than trusting the
// input cut list. The outer patch boundary is intentionally open.
export function verifySeam({ vertices, faces, hit }) {
  const seam = hit !== null && hit > 1 ? [0, hit, 1] : [0, 1];
  const expected = cycle(seam).slice(0, -1);
  const chains = faces.map(({ source, triangles, cut }) => {
    const n = normal(...source.map((i) => vertices[i]));
    for (const t of triangles)
      requireThat(dot(n, normal(...t.map((i) => vertices[i]))) > 0n, 'wrong lifted winding');
    const links = triangles.flatMap(cycle);
    const along = links.filter(([a, b]) => seam.includes(a) && seam.includes(b));
    const forward = cycle(source).some(([a, b]) => a === 0 && b === 1);
    const chain = forward ? seam : seam.slice().reverse();
    requireThat(
      along.length === expected.length &&
        cycle(chain)
          .slice(0, -1)
          .every(([i, j]) => along.some(([a, b]) => a === i && b === j)),
      'broken edge chain',
    );
    if (cut.length)
      requireThat(
        links.some(([a, b]) => key(a, b) === key(...cut)),
        'missing cut',
      );
    return chain;
  });
  requireThat(
    chains[0].every((id, i) => chains[1].at(-1 - i) === id),
    'seam chains must run in opposite directions',
  );
  return chains;
}

const bits = (p) => new Uint32Array(p.buffer, p.byteOffset, p.length).join('/');
export function verifyFloat(result) {
  const { vertices, faces } = result;
  const rounded = vertices.map((p) => new Float32Array(cartesian(p)));
  requireThat(
    rounded.every((p) => p.every(Number.isFinite)),
    'Float32 overflow',
  );
  requireThat(
    new Set(rounded.map((p) => p.join('/'))).size === vertices.length,
    'Float32 vertex collapse',
  );
  // Audit the expanded Float32 triangle streams, including both copies of P.
  for (const { source, triangles, positions } of faces) {
    const n = normal(...source.map((i) => vertices[i]));
    requireThat(positions.length === triangles.length * 9, 'incomplete triangle stream');
    for (const [index, tri] of triangles.entries()) {
      const q = tri.map((id, i) => {
        const start = 9 * index + i * 3;
        const p = positions.subarray(start, start + 3);
        requireThat(bits(p) === bits(rounded[id]), 'different Float32 bits at shared ID');
        return point(p);
      });
      requireThat(dot(n, normal(...q)) > 0n, 'Float32 winding reversal or zero area');
    }
  }
  return verifySeam(result);
}

export function cutFold({ points, plane }, { reverseVisit = false, reverseWinding = false } = {}) {
  const vertices = points.map(point);
  const sources = [
    [0, 1, 2],
    [1, 0, 3],
  ];
  if (reverseWinding) for (const t of sources) t.reverse();
  const { endpoints, hit, hitsComputed } = intersections(vertices, sources, plane);
  const faces = [];
  for (const i of reverseVisit ? [1, 0] : [0, 1]) {
    const source = sources[i];
    faces[i] = splitFace(vertices, source, endpoints(source));
  }
  const result = { vertices, faces, hit, hitsComputed };
  const chains = verifySeam(result);
  const positions = vertices.map((p) => new Float32Array(cartesian(p)));
  for (const [i, f] of faces.entries()) {
    f.chain = chains[i];
    f.positions = new Float32Array(f.triangles.flat().flatMap((id) => Array.from(positions[id])));
  }
  try {
    verifyFloat(result);
    result.float = { ok: true };
  } catch (error) {
    if (!error.message.startsWith('Float32')) throw error;
    result.float = { ok: false, issue: error.message };
  }
  return result;
}

// Control experiment: round each face's two retained coordinates first,
// solve its plane exactly, then round the recovered coordinate to Float32.
export function compareRounding({ vertices, faces, hit }) {
  if (hit === null || hit < 2) return null;
  const copies = faces.map(({ source }) => {
    const { project, lift } = projection(source.map((i) => vertices[i]));
    const xy = binary64(project(vertices[hit])).map(Math.fround);
    const local = lift(exact(xy));
    return new Float32Array(cartesian(local));
  });
  const shared = new Float32Array(cartesian(vertices[hit]));
  return {
    copies,
    shared,
    match: bits(copies[0]) === bits(copies[1]),
    gap: Math.hypot(...Array.from(copies[0], (x, i) => x - copies[1][i])),
  };
}
