import type { Vec3 } from '../../ir/index.js';
import {
  LEGACY_MATERIAL_ID,
  type SurfaceMaterial,
  snapshotMaterial,
} from '../../materials/index.js';
import { binary64 } from '../clipping/rational.js';
import type { Triangle, Tuple } from '../convex.js';
import { type IntermediateGeometry, packGeometry } from '../intermediate.js';
import type { GeometryBuffers } from '../types.js';
import { type Solid, boundary } from './boundary.js';
import {
  type Points,
  type Result,
  type V,
  at,
  cartesian,
  checked,
  corners,
  dot,
  exactPoint,
  normal,
  requireSolid,
} from './exact.js';

// Only a topologically redundant edge can disappear. Equal Float32
// positions on disconnected sheets must never become a shared vertex.
function contract(faces: Map<number, Triangle>, a: number, b: number) {
  const left = new Set<number>();
  const right = new Set<number>();
  const remove: number[] = [];
  const opposite = new Set<number>();
  for (const [i, t] of faces) {
    const l = t.includes(a);
    const r = t.includes(b);
    for (const id of t) {
      if (l) left.add(id);
      if (r) right.add(id);
      if (l && r && id !== a && id !== b) opposite.add(id);
    }
    if (l && r) remove.push(i);
  }
  requireSolid(remove.length === 2 && opposite.size === 2, 'Unsafe Float32 vertex collapse');
  for (const id of left)
    if (id !== a && id !== b && right.has(id))
      requireSolid(opposite.has(id), 'Float32 edge link changed');
  for (const i of remove) faces.delete(i);
  for (const [i, [x, y, z]] of faces)
    if (x === b || y === b || z === b)
      faces.set(i, [x === b ? a : x, y === b ? a : y, z === b ? a : z]);
}

function rounded(s: Solid) {
  const xyz = s.vertices.map((v): Vec3 => {
    const [x, y, z] = cartesian(v);
    return [Math.fround(x), Math.fround(y), Math.fround(z)];
  });
  const points = xyz.map(exactPoint);
  const ids = new Map<string, number>();
  const faces = new Map(s.faces.entries());
  for (const [i, p] of points.entries()) {
    const id = ids.get(p.join());
    if (id === undefined) ids.set(p.join(), i);
    else contract(faces, id, i);
  }
  const vertices: Tuple[] = [];
  const remap = new Map<number, number>();
  function compact(i: number) {
    const id = remap.get(i);
    if (id !== undefined) return id;
    remap.set(i, vertices.length);
    return vertices.push(at(points, i)) - 1;
  }
  const sourceIds = [...faces.keys()];
  const triangles: Triangle[] = [];
  for (const [i, f] of faces) {
    const before = normal(corners(s.vertices, at(s.faces, i)));
    const after = normal(corners(points, f));
    requireSolid(dot(before, after) > 0n, 'Collapsed or reversed Float32 triangle');
    triangles.push([compact(f[0]), compact(f[1]), compact(f[2])]);
  }
  const result = boundary(
    vertices,
    triangles,
    sourceIds.map((i) => at(s.sources, i)),
  );
  requireSolid(result.shells.length === s.shells.length, 'Float32 shell count changed');
  const shells = new Map(
    s.shells.flatMap((shell) => shell.indices.map((i) => [i, shell] as const)),
  );
  for (const shell of result.shells) {
    const parents = new Set(shell.indices.map((i) => shells.get(at(sourceIds, i))));
    const [prior] = parents;
    requireSolid(
      parents.size === 1 && prior?.depth === shell.depth && prior.genus === shell.genus,
      'Float32 shell topology changed',
    );
  }
  return { sourceIds, xyz, points };
}

function unit([x, y, z]: Vec3): Vec3 {
  const d = Math.hypot(x, y, z) || 1;
  return [x / d, y / d, z / d];
}
function direction([x, y, z]: V): Vec3 {
  const abs = (v: bigint) => (v < 0n ? -v : v);
  const w = abs(x) + abs(y) + abs(z);
  const [a, b] = binary64({ x, y, w });
  return unit([a, b, binary64({ x: z, y: 0n, w })[0]]);
}

// Common factors in the three projected subareas cancel. Retain the
// source point denominator opposite each subtriangle.
function barycentric(t: Points, p: Tuple) {
  const [a, b, c] = t;
  const n = normal(t);
  const x = dot(n, normal([p, b, c])) * a[3];
  const y = dot(n, normal([a, p, c])) * b[3];
  const z = dot(n, normal([a, b, p])) * c[3];
  requireSolid(x >= 0n && y >= 0n && z >= 0n, 'Outside source triangle');
  const w = x + y + z;
  return [...binary64({ x, y, w }), binary64({ x: z, y: 0n, w })[0]];
}

export function solidBuffers(s: Solid): Result<GeometryBuffers> {
  return checked('GEO-E011', () => {
    const { xyz, sourceIds, points } = rounded(s);
    const positions: number[] = [];
    const normals: number[] = [];
    const weights: number[] = [];
    const colors: number[] = [];
    const materialTable: SurfaceMaterial[] = [];
    const materialIds: number[] = [];
    const tables = new Map<IntermediateGeometry, Map<number, number>>();
    for (const i of sourceIds) {
      const f = at(s.faces, i);
      const src = at(s.sources, i);
      const { mesh, face } = src;
      const id = mesh.materialIds[face] ?? LEGACY_MATERIAL_ID;
      if (id === LEGACY_MATERIAL_ID) materialIds.push(id);
      else {
        const table = tables.get(mesh) ?? new Map<number, number>();
        tables.set(mesh, table);
        if (!table.has(id))
          table.set(id, materialTable.push(snapshotMaterial(at(mesh.materialTable, id))) - 1);
        materialIds.push(table.get(id) as number);
      }
      const outward = direction(normal(corners(points, f)));
      for (const j of f) {
        const factors = barycentric(src.corners, at(s.vertices, j));
        const interpolate = (values: readonly number[], size: number, k: number) =>
          factors.reduce((sum, w, h) => sum + w * at(values, (face * 3 + h) * size + k), 0);
        positions.push(...at(xyz, j), 1);
        for (let k = 0; k < 4; k++) {
          colors.push(interpolate(mesh.colors, 4, k));
          weights.push(interpolate(mesh.weights, 4, k));
        }
        const val = (k: number) => interpolate(mesh.normals, 3, k) * (src.reversed ? -1 : 1);
        const n = unit([val(0), val(1), val(2)]);
        normals.push(
          ...(n[0] * outward[0] + n[1] * outward[1] + n[2] * outward[2] > 0 ? n : outward),
        );
      }
    }
    const buffers = packGeometry(
      {
        normals,
        weights,
        colors,
        bones: Array(positions.length / 4).fill(0),
        materialTable,
        materialIds,
        primitives: [],
      },
      Float32Array.from(positions),
    );
    for (const stream of [buffers.positions, buffers.normals, buffers.weights, buffers.colors])
      requireSolid(stream.every(Number.isFinite), 'Nonfinite solid buffer');
    return buffers;
  });
}
