import type { Frame, Vec3 } from '../../ir/index.js';
import {
  LEGACY_MATERIAL_ID,
  type SurfaceMaterial,
  snapshotMaterial,
} from '../../materials/index.js';
import { rotateVector } from '../../math/quaternions.js';
import { EPSILON, dot as dot3 } from '../../math/vectors.js';
import { binary64 } from '../clipping/rational.js';
import { type Triangle, type Tuple, placeExact } from '../convex.js';
import { type IntermediateGeometry, packGeometry } from '../intermediate.js';
import type { GeometryBuffers } from '../types.js';
import { type Solid, boundary } from './boundary.js';
import { contracted } from './contraction.js';
import { repairDiagonals } from './diagonals.js';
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
import type { SolidKernel } from './kernel.js';

type Surface = Omit<Solid, 'volume'>;

function audit(
  s: Surface,
  input: readonly Triangle[],
  points: Tuple[],
  faces: Map<number, Triangle>,
  sourceIds: number[],
) {
  const vertices: Tuple[] = [];
  const remap = new Map<number, number>();
  function compact(i: number) {
    const id = remap.get(i);
    if (id !== undefined) return id;
    remap.set(i, vertices.length);
    return vertices.push(at(points, i)) - 1;
  }
  const triangles: Triangle[] = [];
  const audited = [];
  for (const [i, f] of faces) {
    const face = at(input, i);
    const before = normal(corners(s.vertices, face));
    const after = normal(corners(points, f));
    requireSolid(dot(before, after) > 0n, 'Collapsed or reversed Float32 triangle');
    audited.push({ i, face, original: direction(before), outward: direction(after) });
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
  return audited;
}

function rounded(s: Surface) {
  const xyz = s.vertices.map((v): Vec3 => {
    const [x, y, z] = cartesian(v);
    return [Math.fround(x), Math.fround(y), Math.fround(z)];
  });
  const points = xyz.map(exactPoint);
  const faces = contracted(s.faces, points);
  const sourceIds = [...faces.keys()];
  try {
    return { xyz, audited: audit(s, s.faces, points, faces, sourceIds) };
  } catch (error) {
    const revised = repairDiagonals(s, points, sourceIds);
    if (!revised) throw error;
    const retry = contracted(revised, points);
    requireSolid(
      retry.size === sourceIds.length && sourceIds.every((i) => retry.has(i)),
      'Float32 contraction changed',
    );
    return { xyz, audited: audit(s, revised, points, retry, sourceIds) };
  }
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

// normal() includes the first vertex weight twice. Anchor every
// subarea at p and supply the missing opposite corner weight so all
// three share the same scale p.w² * a.w * b.w * c.w.
function barycentric(t: Points, p: Tuple) {
  const [a, b, c] = t;
  const n = normal(t);
  const x = dot(n, normal([p, b, c])) * a[3];
  const y = dot(n, normal([p, c, a])) * b[3];
  const z = dot(n, normal([p, a, b])) * c[3];
  requireSolid(x >= 0n && y >= 0n && z >= 0n, 'Outside source triangle');
  const w = x + y + z;
  return [...binary64({ x, y, w }), binary64({ x: z, y: 0n, w })[0]];
}

// Only factors are shared. A vertex at a seam has a different basis on each side.
function factorLookup() {
  const sources = new Map<Points, Map<Tuple, number[]>>();
  return (t: Points, p: Tuple) => {
    let vertices = sources.get(t);
    if (!vertices) {
      vertices = new Map();
      sources.set(t, vertices);
    }
    let factors = vertices.get(p);
    if (!factors) {
      factors = barycentric(t, p);
      vertices.set(p, factors);
    }
    return factors;
  };
}

// Source corners and interpolation stay local. Only the boundary used
// for orientation, diagonal selection and Float32 checks is placed.
function placed(s: Solid, frame?: Frame): Surface {
  if (
    !frame ||
    (frame.scale === 1 &&
      frame.orientation[3] === 1 &&
      frame.orientation.slice(0, 3).every((v) => v === 0) &&
      frame.position.every((v) => v === 0))
  )
    return s;
  const transform = {
    translation: frame.position,
    orientation: frame.orientation,
    scale: frame.scale,
  };
  return {
    vertices: s.vertices.map((p) => placeExact(p, transform)),
    faces: frame.scale < 0 ? s.faces.map(([a, b, c]): Triangle => [a, c, b]) : s.faces,
    sources: s.sources,
    shells: s.shells,
  };
}

export function solidBuffers(
  s: Solid,
  frame?: Frame,
  kernel: SolidKernel = 'native',
): Result<GeometryBuffers> {
  return checked('GEO-E011', () => {
    // Manifold has already rounded positions and normals to Float32 before placement.
    const tangentTolerance = kernel === 'manifold' ? 2 ** -20 : EPSILON;
    const { xyz, audited } = rounded(placed(s, frame));
    const positions: number[] = [];
    const normals: number[] = [];
    const weights: number[] = [];
    const colors: number[] = [];
    const materialTable: SurfaceMaterial[] = [];
    const materialIds: number[] = [];
    const lookup = factorLookup();
    const tables = new Map<IntermediateGeometry, Map<number, number>>();
    for (const { i, face: f, original, outward } of audited) {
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
      for (const j of f) {
        const factors = lookup(src.corners, at(s.vertices, j));
        const interpolate = (values: readonly number[], size: number, k: number) =>
          factors.reduce((sum, w, h) => sum + w * at(values, (face * 3 + h) * size + k), 0);
        positions.push(...at(xyz, j), 1);
        for (let k = 0; k < 4; k++) {
          colors.push(interpolate(mesh.colors, 4, k));
          weights.push(interpolate(mesh.weights, 4, k));
        }
        const val = (k: number) => interpolate(mesh.normals, 3, k) * (src.reversed ? -1 : 1);
        const local = unit([val(0), val(1), val(2)]);
        const n = frame
          ? unit(
              rotateVector(
                frame.orientation,
                frame.scale < 0 ? [-local[0], -local[1], -local[2]] : local,
              ),
            )
          : local;
        // Float32 rounding can tilt a narrow cut toward a tangent profile normal.
        const valid = dot3(n, original) > tangentTolerance && dot3(n, outward) > tangentTolerance;
        normals.push(...(valid ? n : outward));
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
