import type { Quat, Vec3 } from '../ir/index.js';
import { dyadic, gcd } from './clipping/rational.js';
import type { IntermediateGeometry, ProfilePlacement } from './intermediate.js';
import type { GeometryDiagnostic } from './types.js';

export type Tuple = readonly [bigint, bigint, bigint, bigint];
export type Triangle = readonly [number, number, number];
type Vector = readonly [bigint, bigint, bigint];
export type ConvexResult =
  | {
      readonly ok: true;
      readonly vertices: readonly Tuple[];
      readonly faces: readonly Triangle[];
      readonly planes: readonly Tuple[];
      readonly diagnostics: readonly [];
    }
  | { readonly ok: false; readonly diagnostics: readonly GeometryDiagnostic[] };

function requireProfile(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message);
}

// All components have a power-of-two denominator. Keep a common scale
// through the rotation so that no intermediate operation rounds a corner.
function lift(values: Vec3 | Quat) {
  const parts = values.map(dyadic);
  const shift = Math.max(...parts.map(([, s]) => s));
  const component = (i: number) => {
    const part = parts[i];
    return part ? part[0] << BigInt(shift - part[1]) : 0n;
  };
  const vector: Vector = [component(0), component(1), component(2)];
  return { vector, scalar: component(3), w: 1n << BigInt(shift) };
}

function reduce(x: bigint, y: bigint, z: bigint, w: bigint): Tuple {
  const divisor = gcd(gcd(x, y), gcd(z, w));
  return [x / divisor, y / divisor, z / divisor, w / divisor];
}

function cross(a: Vector, b: Vector): Vector {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Vector | Tuple, b: Vector | Tuple) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function place(p: ProfilePlacement): Tuple {
  const { vector, w } = lift(p.local);
  return placeExact([...vector, w], p);
}

// The same exact similarity transform places both dyadic profile
// corners and arbitrary rational vertices from chained solid cuts.
export function placeExact([x, y, z, lw]: Tuple, p: Omit<ProfilePlacement, 'local'>): Tuple {
  const v: Vector = [x, y, z];
  const { vector: t, w: tw } = lift(p.translation);
  const [scale, shift] = dyadic(p.scale);
  // The denominator of q cancels against the squared norm in q v q^-1.
  const { vector: u, scalar: s } = lift(p.orientation);
  const norm = dot(u, u) + s * s;
  requireProfile(norm > 0n, 'Invalid placement quaternion');
  const r = cross(u, v);
  const d = cross(u, [s * v[0] + r[0], s * v[1] + r[1], s * v[2] + r[2]]);
  const w = (lw << BigInt(shift)) * norm;
  const coordinate = (i: 0 | 1 | 2) => t[i] * w + tw * scale * (v[i] * norm + 2n * d[i]);
  return reduce(coordinate(0), coordinate(1), coordinate(2), tw * w);
}

export function recoverProfileVertices(mesh: IntermediateGeometry) {
  const vertices: Tuple[] = [];
  const used = new Set<string>();
  for (const [i, id] of mesh.indices.entries()) {
    const p = mesh.sources[i]?.profile;
    requireProfile(p && mesh.bones[i] === 0, 'Expected static profile corners');
    const point = place(p);
    const previous = vertices[id];
    if (previous) {
      requireProfile(
        previous.every((n, j) => n === point[j]),
        'Conflicting placements at a shared position',
      );
    } else {
      const key = point.join();
      requireProfile(!used.has(key), 'Duplicate reconstructed position');
      used.add(key);
      vertices[id] = point;
    }
  }
  return vertices;
}

function offset(a: Tuple, b: Tuple): Vector {
  return [a[0] * b[3] - b[0] * a[3], a[1] * b[3] - b[1] * a[3], a[2] * b[3] - b[2] * a[3]];
}

function support(points: readonly Tuple[], a: Tuple, b: Tuple, c: Tuple) {
  const n = cross(offset(b, a), offset(c, a));
  requireProfile(n.some(Boolean), 'Degenerate profile triangle');
  const plane = reduce(n[0] * a[3], n[1] * a[3], n[2] * a[3], dot(n, a));
  let positive = false;
  let negative = false;
  for (const p of points) {
    const distance = dot(plane, p) - plane[3] * p[3];
    if (distance > 0n) positive = true;
    if (distance < 0n) negative = true;
    requireProfile(!(positive && negative), 'Nonconvex profile shell');
  }
  requireProfile(positive || negative, 'Flat profile shell');
  const outward: Tuple = positive ? [-plane[0], -plane[1], -plane[2], -plane[3]] : plane;
  return { outward, reverse: positive };
}

// Incidence uses original corner IDs, so reversing a face flips the
// direction of all three edge uses without changing their neighbours.
function checkShell(mesh: IntermediateGeometry, reversed: readonly boolean[]) {
  const adjacent = reversed.map(() => [] as number[]);
  for (const { a, corners } of mesh.edges) {
    requireProfile(corners.length === 2, 'Expected two uses of every profile edge');
    const i = corners[0] as number;
    const j = corners[1] as number;
    const f = Math.floor(i / 3);
    const g = Math.floor(j / 3);
    const forward = (k: number, t: number) => (mesh.indices[k] === a) !== reversed[t];
    requireProfile(forward(i, f) !== forward(j, g), 'Inconsistent profile edge winding');
    adjacent[f]?.push(g);
    adjacent[g]?.push(f);
  }
  const connected = new Set([0]);
  for (const face of connected) for (const other of adjacent[face] ?? []) connected.add(other);
  requireProfile(connected.size === reversed.length, 'Disconnected profile shell');
  requireProfile(
    mesh.positions.length - mesh.edges.length + reversed.length === 2,
    'Invalid convex shell topology',
  );
}

export function prepareConvexProfile(mesh: IntermediateGeometry): ConvexResult {
  try {
    const count = mesh.indices.length / 3;
    requireProfile(count >= 4 && mesh.positions.length >= 4, 'Insufficient profile geometry');
    requireProfile(
      count * mesh.positions.length <= 4_000_000,
      'Profile plane test budget exceeded',
    );
    const vertices = recoverProfileVertices(mesh);
    const planes = new Map<string, Tuple>();
    const faces: Triangle[] = [];
    const reversed: boolean[] = [];
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const a = mesh.indices[i] as number;
      const b = mesh.indices[i + 1] as number;
      const c = mesh.indices[i + 2] as number;
      const { outward, reverse } = support(
        vertices,
        vertices[a] as Tuple,
        vertices[b] as Tuple,
        vertices[c] as Tuple,
      );
      planes.set(outward.join(), outward);
      faces.push(reverse ? [a, c, b] : [a, b, c]);
      reversed.push(reverse);
    }
    checkShell(mesh, reversed);
    return { ok: true, vertices, faces, planes: [...planes.values()], diagnostics: [] };
  } catch (error) {
    return {
      ok: false,
      diagnostics: [
        {
          code: 'GEO-E008',
          message: error instanceof Error ? error.message : 'Invalid convex profile',
        },
      ],
    };
  }
}
