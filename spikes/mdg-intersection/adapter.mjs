import { prepareConvexProfile } from '../../src/geometry/convex.ts';
import { expandGeometry } from '../../src/geometry/intermediate.ts';
import { LEGACY_MATERIAL_ID as legacy } from '../../src/materials/index.ts';
import { intersect, intersectSolids, measure } from '../convex-intersection/intersect.mjs';
import { triangulate } from '../face-subdivision/subdivide.mjs';
import {
  cartesian,
  cross,
  cycle,
  dot,
  gcd,
  normal,
  point,
  projection,
} from '../folded-seam/fold.mjs';
import { auditShell, number, planeOf } from '../tetra-section/section.mjs';

function check(ok, message) {
  if (!ok) throw Error(message);
}

// Snapshot positions are already posed. Weld XYZ only, and keep the
// triangle and corner order as a direct lookup into the source streams.
export function adapt(g) {
  const count = g.bones.length;
  check(
    count > 0 && count % 3 === 0 && g.bones.every((b) => b === 0),
    'expected baked triangle buffers',
  );
  for (const [field, width] of [
    ['positions', 4],
    ['normals', 3],
    ['weights', 4],
    ['colors', 4],
  ])
    check(g[field].length === width * count && g[field].every(Number.isFinite), `invalid ${field}`);
  if (g.materials || g.materialIds)
    check(
      g.materials &&
        g.materialIds?.length === count / 3 &&
        g.materialIds.every((id) => id === legacy || g.materials[id]),
      'invalid material table',
    );
  const vertices = [];
  const faces = [];
  const ids = new Map();
  for (let i = 0; i < count; i++) {
    const p = Array.from(g.positions.subarray(i * 4, i * 4 + 3));
    check(g.positions[i * 4 + 3] === 1, 'expected homogeneous positions');
    const key = p.join();
    if (!ids.has(key)) {
      ids.set(key, vertices.length);
      vertices.push(p);
    }
    if (i % 3 === 0) faces.push([]);
    faces.at(-1).push(ids.get(key));
  }
  return { vertices, faces };
}

// Worst distance by which the other points straddle a triangle plane.
// Descriptive only. No tolerance is used to change the mesh.
export function diagnose(g) {
  return diagnoseMesh(adapt(g));
}

export function diagnoseMesh({ vertices, faces }) {
  const points = vertices.map(point);
  let maxOutside = 0;
  let straddled = 0;
  for (const t of faces) {
    const n = planeOf(...t.map((i) => points[i]));
    const length = Math.hypot(...n.slice(0, 3).map(Number));
    let lo = 0;
    let hi = 0;
    for (const p of points) {
      const d = Number(dot(n, p) - n[3] * p[3]) / Number(p[3]) / length;
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
    if (lo < 0 && hi > 0) straddled++;
    maxOutside = Math.max(maxOutside, Math.min(-lo, hi));
  }
  return {
    corners: faces.length * 3,
    vertices: vertices.length,
    triangles: faces.length,
    straddled,
    maxOutside,
  };
}

// Intersect each original surface triangle with the other half-spaces.
// Keeping the triangle intact as a parent retains material boundaries,
// UV seams and discontinuous normals even on a single supporting plane.
function clip(polygon, plane) {
  const out = [];
  const d = (p) => dot(plane, p) - plane[3] * p[3];
  for (const [a, b] of cycle(polygon)) {
    const da = d(a);
    const db = d(b);
    if (da <= 0n) out.push(a);
    if (da * db < 0n) {
      const raw = b.map((x, i) => da * x - db * a[i]);
      const k = raw.reduce(gcd, 0n) * (raw[3] < 0n ? -1n : 1n);
      out.push(raw.map((v) => v / k));
    }
  }
  return out;
}

function patches(run) {
  const polygons = [];
  const registry = new Map();
  const vertices = [];
  function intern(p) {
    const k = p.join();
    if (!registry.has(k)) {
      registry.set(k, vertices.length);
      vertices.push(p);
    }
    return registry.get(k);
  }
  for (const [input, source] of [run.a, run.b].entries()) {
    const planes = (input ? run.a : run.b).planes.map((n) => n.map(BigInt));
    const shared = new Set(planes.map((p) => p.join()));
    for (const [triangle, t] of source.faces.entries()) {
      let poly = t.map((i) => source.vertices[i]);
      const plane = planeOf(...poly);
      if (input && shared.has(plane.join())) continue; // A owns coincident faces.
      for (const n of planes) {
        poly = clip(poly, n);
        if (poly.length < 3) break;
      }
      if (poly.length >= 3) polygons.push({ input, triangle, plane, ids: poly.map(intern) });
    }
  }
  return { vertices, polygons };
}

function compare(p, q, axis) {
  const v = p[axis] * q[3] - q[axis] * p[3];
  return v < 0n ? -1 : v > 0n ? 1 : 0;
}
// Diagonals of either source can divide a cut edge. Propagate every
// interior point along that edge to its neighbour before triangulating.
function synchronize(vertices, ids) {
  return cycle(ids).flatMap(([i, j]) => {
    const a = vertices[i];
    const b = vertices[j];
    const axis = [0, 1, 2].find((k) => compare(a, b, k) !== 0);
    check(axis !== undefined, 'zero edge');
    const direction = compare(a, b, axis);
    const inner = [];
    for (const [id, p] of vertices.entries()) {
      if (
        compare(a, p, axis) === direction &&
        compare(p, b, axis) === direction &&
        !normal(a, b, p).some(Boolean)
      )
        inner.push(id);
    }
    return [i, ...inner.sort((l, r) => -direction * compare(vertices[l], vertices[r], axis))];
  });
}
function triangulateSurface(run) {
  const { vertices, polygons } = patches(run);
  const faces = [];
  const origins = [];
  let insertions = 0;
  for (const { ids, plane, input, triangle } of polygons) {
    const ring = synchronize(vertices, ids);
    insertions += ring.length - ids.length;
    const { project } = projection(ids.slice(0, 3).map((i) => vertices[i]));
    const local = ring.map((i) => project(vertices[i]));
    const order = ring.map((_, i) => i);
    if (area(...ids.slice(0, 3).map((i) => project(vertices[i]))) < 0n) order.reverse();
    for (const t of triangulate(local, [order]).triangles) {
      const tri = t.map((i) => ring[i]);
      if (dot(normal(...tri.map((i) => vertices[i])), plane) < 0n) tri.reverse();
      faces.push(tri);
      origins.push({ input, triangle });
    }
  }
  const { volume } = auditShell(vertices, faces);
  return { vertices, faces, volume, origins, insertions };
}

function area(a, b, c) {
  return (
    a.x * (b.y * c.w - c.y * b.w) + a.y * (b.w * c.x - c.w * b.x) + a.w * (b.x * c.y - c.x * b.y)
  );
}
function barycentric(corners) {
  const { project } = projection(corners);
  const v = corners.map(project);
  const total = area(...v);
  return (p) => {
    const q = project(p);
    return v.map((a, i) => {
      const n = a.w * area(q, v[(i + 1) % 3], v[(i + 2) % 3]);
      const d = total * q.w;
      check(n * d >= 0n, 'corner outside parent triangle');
      return d > 0n ? number([n, d]) : number([-n, -d]);
    });
  };
}
function unit(n) {
  const length = Math.hypot(...n);
  return length ? n.map((x) => x / length) : n;
}
export function expand(surface, sources, meshes, solids) {
  const positions = [];
  const colors = [];
  const normals = [];
  const weights = [];
  const materialIds = [];
  const materials = [];
  const remap = new Map();
  const xyz = surface.vertices.map(cartesian);
  for (const [i, t] of surface.faces.entries()) {
    const { input, triangle, reversed } = surface.origins[i];
    const src = sources[input];
    const id = src.materialIds?.[triangle] ?? legacy;
    if (id === legacy) materialIds.push(legacy);
    else {
      const key = `${input}/${id}`;
      if (!remap.has(key)) {
        remap.set(key, materials.length);
        materials.push(structuredClone(src.materials[id]));
      }
      materialIds.push(remap.get(key));
    }
    const sample = barycentric(meshes[input].faces[triangle].map((j) => solids[input].vertices[j]));
    const [a, b, c] = t.map((j) => xyz[j]);
    const fromA = (p) => p.map((x, k) => x - a[k]);
    const outward = unit(cross(fromA(b), fromA(c)));
    for (const j of t) {
      positions.push(...xyz[j], 1);
      const w = sample(surface.vertices[j]);
      const interpolate = (array, width) =>
        Array.from({ length: width }, (_, k) =>
          w.reduce((s, x, l) => s + x * array[(3 * triangle + l) * width + k], 0),
        );
      colors.push(...interpolate(src.colors, 4));
      weights.push(...interpolate(src.weights, 4));
      const original = unit(interpolate(src.normals, 3));
      const n = reversed ? original.map((x) => -x) : original;
      normals.push(...(dot(n, outward) > 0 ? n : outward));
    }
  }
  const buffers = {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    weights: new Float32Array(weights),
    bones: new Uint16Array(surface.faces.length * 3),
  };
  if (materials.length)
    Object.assign(buffers, { materials, materialIds: new Uint32Array(materialIds) });
  return buffers;
}

export function cut(left, right) {
  const a = adapt(left);
  const b = adapt(right);
  return finishCut(intersect({ a, b }), left, right, a, b);
}

export function profileOperand(mesh) {
  const prepared = prepareConvexProfile(mesh);
  check(prepared.ok, prepared.diagnostics[0]?.message);
  const { vertices, faces, planes } = prepared;
  const { volume } = auditShell(vertices, faces);
  const original = Array.from({ length: faces.length }, (_, i) =>
    mesh.indices.slice(3 * i, 3 * i + 3),
  );
  return {
    solid: { vertices, faces, planes, volume, change: 'start' },
    buffers: expandGeometry(mesh),
    faces: original,
  };
}

export function cutProfiles(left, right) {
  return finishCut(
    intersectSolids({ a: left.solid, b: right.solid }),
    left.buffers,
    right.buffers,
    left,
    right,
  );
}

function finishCut(run, left, right, a, b) {
  const clean = run.steps.at(-1);
  if (!clean.faces.length) return { ...clean, clean, buffers: null, origins: [], insertions: 0 };
  const surface = triangulateSurface(run);
  const [n, d] = surface.volume;
  check(
    n === clean.volume[0] && d === clean.volume[1],
    'volume disagrees with convex intersection',
  );
  const rounded = measure(surface);
  check(rounded.ok, rounded.issue);
  const buffers = expand(surface, [left, right], [a, b], [run.a, run.b]);
  return { ...surface, clean, buffers, rounded };
}
