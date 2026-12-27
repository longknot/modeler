import { quads } from '../box-section/section.mjs';
import { triangulate } from '../face-subdivision/subdivide.mjs';
import { dot, gcd, normal, projection } from '../folded-seam/fold.mjs';
import { auditLocal, auditShell, boundary, emit, sectionExact } from '../tetra-section/section.mjs';

import { meshSolid } from './mesh.mjs';
function check(ok, message) {
  if (!ok) throw Error(message);
}

// Local axes are the columns of the rotation matrix times |q|².
// Small integer fixtures give integer plane equations and rational
// vertices even when neither box is aligned with a world axis.
export function solid(spec) {
  if ('vertices' in spec || 'faces' in spec) return meshSolid(spec);
  const { centre, half, q } = spec;
  check([...centre, ...half, ...q].every(Number.isSafeInteger), 'expected integer fixture');
  check(
    half.every((h) => h > 0),
    'invalid half extent',
  );
  const [x, y, z, w] = q.map(BigInt);
  const d = x * x + y * y + z * z + w * w;
  check(d > 0n, 'zero rotation quaternion');
  const axes = [
    [d - 2n * (y * y + z * z), 2n * (x * y + z * w), 2n * (x * z - y * w)],
    [2n * (x * y - z * w), d - 2n * (x * x + z * z), 2n * (y * z + x * w)],
    [2n * (x * z + y * w), 2n * (y * z - x * w), d - 2n * (x * x + y * y)],
  ];
  const origin = centre.map(BigInt);
  const extents = half.map(BigInt);
  const planes = axes.flatMap((axis, i) =>
    [-1n, 1n].map((s) => {
      const n = axis.map((v) => s * v);
      return [...n, dot(n, origin) + extents[i] * d].map(Number);
    }),
  );
  // The existing section spike takes plane coefficients as numbers.
  check(planes.flat().every(Number.isSafeInteger), 'plane exceeds exact integer range');
  const ring = [
    [-1n, -1n],
    [1n, -1n],
    [1n, 1n],
    [-1n, 1n],
  ];
  const points = [-1n, 1n].flatMap((level) =>
    ring.map(([a, b]) => {
      const local = [a, b, level].map((s, i) => s * extents[i]);
      const p = origin.map(
        (v, j) =>
          v * d +
          dot(
            local,
            axes.map((axis) => axis[j]),
          ),
      );
      const raw = [...p, d];
      const g = raw.reduce(gcd, 0n);
      return raw.map((n) => n / g);
    }),
  );
  const faces = quads.flatMap(([a, b, c, e]) => [
    [a, b, c],
    [a, c, e],
  ]);
  const volume = [half.reduce((s, h) => s * BigInt(h), 8n), 1n];
  const actual = auditShell(points, faces).volume;
  check(actual[0] === volume[0] && actual[1] === 1n, 'invalid source volume');
  return { vertices: points, faces, planes, volume, change: 'start' };
}

// Compare coordinates as exact fractions. A cyclic shift preserves winding.
function compare(a, b) {
  for (let i = 0; i < 3; i++) {
    const d = a[i] * b[3] - b[i] * a[3];
    if (d) return d < 0n ? -1 : 1;
  }
  return 0;
}
function rotateToFirst(ring, less) {
  const start = ring.reduce((best, id, i) => (less(id, ring[best]) ? i : best), 0);
  return [...ring.slice(start), ...ring.slice(0, start)];
}

// Group all triangles of an outward planar patch. Removing collinear
// points is safe here only because every adjacent patch is rebuilt too.
function consolidate(vertices, faces, planes) {
  const ns = planes.map((p) => p.map(BigInt));
  const groups = new Map();
  for (const t of faces) {
    const plane = ns.find((n) => t.every((i) => dot(n, vertices[i]) === n[3] * vertices[i][3]));
    check(plane, 'missing supporting plane');
    if (!groups.has(plane)) groups.set(plane, []);
    groups.get(plane).push(t);
  }
  const mesh = [];
  for (const [plane, triangles] of groups) {
    const rim = boundary(triangles);
    const extreme = rim.filter((id, i) =>
      normal(vertices[rim.at(i - 1)], vertices[id], vertices[rim[(i + 1) % rim.length]]).some(
        Boolean,
      ),
    );
    check(extreme.length >= 3, 'degenerate planar patch');
    // Earcut can choose another diagonal if a different cut happens to
    // assign the lowest ID. Anchor the polygon in world coordinates.
    const corners = rotateToFirst(extreme, (i, j) => compare(vertices[i], vertices[j]) < 0);
    const { project } = projection(corners.slice(0, 3).map((i) => vertices[i]));
    const local = corners.map((i) => project(vertices[i]));
    for (const t of triangulate(local, [corners.map((_, i) => i)]).triangles) {
      const ids = t.map((i) => corners[i]);
      if (dot(normal(...ids.map((i) => vertices[i])), plane) < 0n) ids.reverse();
      mesh.push(ids);
    }
  }
  return mesh;
}
function compact(vertices, faces, canonical = false) {
  const used = [...new Set(faces.flat())];
  if (canonical) used.sort((i, j) => compare(vertices[i], vertices[j]));
  const ids = new Map(used.map((id, i) => [id, i]));
  const triangles = faces.map((t) => t.map((i) => ids.get(i)));
  if (canonical) {
    for (const [i, t] of triangles.entries()) triangles[i] = rotateToFirst(t, (a, b) => a < b);
    triangles.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  }
  return { vertices: used.map((i) => vertices[i]), faces: triangles };
}

export function advance(current, plane, merge = true) {
  const planes = [...current.planes, plane];
  if (!current.faces.length) return { ...current, planes, change: 'empty' };
  const cut = sectionExact(current.vertices, current.faces, plane, current.volume);
  const keep = cut.parts.find((p) => p.side === -1);
  if (!keep) return { vertices: [], faces: [], volume: [0n, 1n], planes, change: 'empty' };
  if (!cut.loop.length) return { ...current, planes, change: 'kept' };
  const pieces = [...keep.skin, ...keep.cap];
  const faces = merge ? consolidate(cut.vertices, pieces, planes) : pieces;
  const mesh = compact(cut.vertices, faces, merge);
  const { volume } = auditShell(mesh.vertices, mesh.faces);
  check(
    volume[0] === keep.volume[0] && volume[1] === keep.volume[1],
    'volume changed after rebuilding patches',
  );
  return { ...mesh, volume, planes, change: 'cut', before: pieces.length };
}
export function intersect({ a, b }, options) {
  return intersectSolids({ a: solid(a), b: solid(b) }, options);
}

// Inputs already carry exact vertices, outward planes and audited volumes.
export function intersectSolids(
  { a, b },
  { swap = false, order, merge = true, reverse = false } = {},
) {
  const left = swap ? b : a;
  const right = swap ? a : b;
  const indices = right.planes.map((_, i) => i);
  const sequence = order ?? (reverse ? indices.slice().reverse() : indices);
  check(
    sequence.length === indices.length && indices.every((i) => sequence.includes(i)),
    'invalid plane order',
  );
  // Even a contained solid needs the same triangulation as the
  // result of clipping the enclosing solid to its supporting planes.
  const steps = [
    merge
      ? {
          ...left,
          ...compact(left.vertices, consolidate(left.vertices, left.faces, left.planes), true),
        }
      : left,
  ];
  for (const i of sequence) steps.push(advance(steps.at(-1), right.planes[i], merge));
  return { a: left, b: right, steps, sequence };
}
export function measure({ vertices, faces, volume }, local = false) {
  if (!faces.length) return null;
  const parts = [{ skin: faces, cap: [], volume }];
  return local ? auditLocal({ vertices, parts, volume }) : emit(vertices, parts, volume);
}
