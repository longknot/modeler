import type { Quat, Vec3 } from '../ir/index.js';
import type { SurfaceMaterial } from '../materials/index.js';
import type { AnalyticPrimitive } from './primitives.js';
import type { GeometryBuffers, GeometryDiagnostic } from './types.js';

export interface ProfilePlacement {
  readonly local: Vec3;
  readonly translation: Vec3;
  readonly orientation: Quat;
  readonly scale: number;
}

export interface CornerSource {
  readonly commandIndex: number;
  readonly profile?: ProfilePlacement;
}

interface Edge {
  readonly a: number;
  readonly b: number;
  readonly corners: readonly number[];
}

interface Attributes {
  readonly normals: readonly number[];
  readonly colors: readonly number[];
  readonly weights: readonly number[];
  readonly bones: readonly number[];
  readonly materialTable: readonly SurfaceMaterial[];
  readonly materialIds: readonly number[];
  readonly primitives: readonly AnalyticPrimitive[];
}

/** Only position indices are shared. Face i starts at corner 3*i. */
export interface IntermediateGeometry extends Attributes {
  readonly positions: readonly Vec3[];
  readonly indices: readonly number[];
  readonly edges: readonly Edge[];
  readonly sources: readonly CornerSource[];
  readonly negativeZeros: Uint8Array;
}

export type IntermediateResult =
  | { readonly ok: true; readonly mesh: IntermediateGeometry; readonly diagnostics: readonly [] }
  | {
      readonly ok: false;
      readonly mesh: null;
      readonly diagnostics: readonly GeometryDiagnostic[];
    };

function incidence(indices: readonly number[]): Edge[] {
  const edges = new Map<string, { a: number; b: number; corners: number[] }>();
  for (let i = 0; i < indices.length; i++) {
    const start = indices[i] as number;
    const end = indices[i % 3 === 2 ? i - 2 : i + 1] as number;
    const a = Math.min(start, end);
    const b = Math.max(start, end);
    const key = `${a},${b}`;
    const edge = edges.get(key);
    if (edge) edge.corners.push(i);
    else edges.set(key, { a, b, corners: [i] });
  }
  return [...edges.values()];
}

export function indexGeometry(
  raw: Attributes & { readonly positions: readonly number[] },
  sources: readonly CornerSource[],
): IntermediateGeometry {
  const positions: Vec3[] = [];
  const indices: number[] = [];
  const ids = new Map<string, number>();
  const negativeZeros = new Uint8Array(raw.bones.length);
  for (const [i, bone] of raw.bones.entries()) {
    const x = raw.positions[4 * i] as number;
    const y = raw.positions[4 * i + 1] as number;
    const z = raw.positions[4 * i + 2] as number;
    // Finite Number strings round-trip, except for the sign of zero.
    const key = `${bone},${x},${y},${z}`;
    let id = ids.get(key);
    if (id === undefined) {
      id = positions.length;
      ids.set(key, id);
      positions.push([x, y, z]);
    }
    negativeZeros[i] =
      (Object.is(x, -0) ? 1 : 0) | (Object.is(y, -0) ? 2 : 0) | (Object.is(z, -0) ? 4 : 0);
    indices.push(id);
  }
  const { normals, colors, weights, bones, materialTable, materialIds, primitives } = raw;
  return {
    positions,
    indices,
    edges: incidence(indices),
    negativeZeros,
    sources,
    normals,
    colors,
    weights,
    bones,
    materialTable,
    materialIds,
    primitives,
  };
}

export function packGeometry(raw: Attributes, positions: Float32Array): GeometryBuffers {
  return {
    ...(raw.materialTable.length
      ? { materials: raw.materialTable, materialIds: Uint32Array.from(raw.materialIds) }
      : {}),
    positions,
    normals: Float32Array.from(raw.normals),
    colors: Float32Array.from(raw.colors),
    weights: Float32Array.from(raw.weights),
    bones: Uint16Array.from(raw.bones),
    ...(raw.primitives.length ? { primitives: raw.primitives } : {}),
  };
}

export function expandGeometry(mesh: IntermediateGeometry): GeometryBuffers {
  const positions = new Float32Array(4 * mesh.indices.length);
  for (const [i, id] of mesh.indices.entries()) {
    const point = mesh.positions[id] as Vec3;
    const signs = mesh.negativeZeros[i] as number;
    for (const [axis, x] of point.entries()) {
      positions[4 * i + axis] = x === 0 ? (signs & (1 << axis) ? -0 : 0) : x;
    }
    positions[4 * i + 3] = 1;
  }
  return packGeometry(mesh, positions);
}
