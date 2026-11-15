import type {
  FieldBounds,
  IsoDiagnostic,
  IsoResult,
  IsosurfaceMesh,
  ScalarField,
  Vec3,
} from './types.js';

const EPSILON = 1e-12;

const CELL_CORNERS: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 0, 1],
  [0, 0, 1],
  [0, 1, 0],
  [1, 1, 0],
  [1, 1, 1],
  [0, 1, 1],
];

const TETRAHEDRA: readonly (readonly [number, number, number, number])[] = [
  [0, 1, 2, 6],
  [0, 2, 3, 6],
  [0, 3, 7, 6],
  [0, 7, 4, 6],
  [0, 4, 5, 6],
  [0, 5, 1, 6],
];

interface SampleGrid {
  readonly values: Float64Array;
  readonly positions: Vec3[];
  readonly normals: Vec3[];
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly resolution: readonly [number, number, number];
  readonly bounds: FieldBounds;
}

interface CachedVertex {
  readonly id: string;
  readonly position: Vec3;
  readonly normal: Vec3;
}

type Edge = readonly [number, number];

export function marchingCubes(field: ScalarField, isoValue = 0): IsoResult<IsosurfaceMesh> {
  if (typeof isoValue !== 'number' || !Number.isFinite(isoValue)) {
    return failure('ISO-E003', 'isoValue must be finite');
  }
  try {
    if (!isValidField(field)) {
      return failure('ISO-E003', 'Malformed scalar field');
    }
    return extract(field, isoValue);
  } catch (error) {
    return failure('ISO-E004', error instanceof Error ? error.message : 'Field evaluation failed');
  }
}

function extract(field: ScalarField, isoValue: number): IsoResult<IsosurfaceMesh> {
  const grid = sampleGrid(field);
  if (!grid.ok) return failure(grid.code, grid.message);

  const positions: number[] = [];
  const normals: number[] = [];
  const cache = new Map<string, CachedVertex>();
  const { values, positions: samplePositions, nx, ny, nz } = grid.value;

  for (let ix = 0; ix < nx - 1; ix++) {
    for (let iy = 0; iy < ny - 1; iy++) {
      for (let iz = 0; iz < nz - 1; iz++) {
        const cornerIndices: number[] = [];
        const cornerPositions: Vec3[] = [];
        const cornerValues: number[] = [];
        for (const [dx, dy, dz] of CELL_CORNERS) {
          const sx = ix + dx;
          const sy = iy + dy;
          const sz = iz + dz;
          const index = sx + nx * (sy + ny * sz);
          cornerIndices.push(index);
          cornerPositions.push(samplePositions[index] as Vec3);
          cornerValues.push(values[index] as number);
        }
        for (const tetrahedron of TETRAHEDRA) {
          const triangles = triangulateTetra(
            tetrahedron,
            cornerIndices,
            cornerValues,
            isoValue,
            grid.value,
            cache,
          );
          for (const triangle of triangles) {
            if (triangle === null) continue;
            const { vertices, outward } = triangle;
            if (!emitTriangle(vertices, outward, positions, normals)) {
              return failure('ISO-E004', 'Non-finite value after Float32 conversion');
            }
          }
        }
      }
    }
  }

  return {
    ok: true,
    value: { positions: Float32Array.from(positions), normals: Float32Array.from(normals) },
    diagnostics: [],
  };
}

interface TetraTriangle {
  readonly vertices: readonly [CachedVertex, CachedVertex, CachedVertex];
  readonly outward: Vec3;
}

function triangulateTetra(
  tetrahedron: readonly [number, number, number, number],
  cornerIndices: readonly number[],
  cornerValues: readonly number[],
  isoValue: number,
  grid: SampleGrid,
  cache: Map<string, CachedVertex>,
): TetraTriangle[] {
  const inside: number[] = [];
  const outside: number[] = [];
  for (let local = 0; local < 4; local++) {
    const value = cornerValues[tetrahedron[local] as number] as number;
    if (value > isoValue) inside.push(local);
    else outside.push(local);
  }

  const cornerPosition = (local: number): Vec3 =>
    grid.positions[cornerIndices[tetrahedron[local] as number] as number] as Vec3;
  const outward = subtract(
    centroid(outside.map(cornerPosition)),
    centroid(inside.map(cornerPosition)),
  );

  let edges: Edge[][] = [];
  if (inside.length === 1 && outside.length === 3) {
    const a = inside[0] as number;
    edges = [outside.map((c) => [a, c] as Edge)];
  } else if (inside.length === 3 && outside.length === 1) {
    const d = outside[0] as number;
    edges = [inside.map((a) => [a, d] as Edge)];
  } else if (inside.length === 2 && outside.length === 2) {
    const a = inside[0] as number;
    const b = inside[1] as number;
    const c = outside[0] as number;
    const d = outside[1] as number;
    edges = [
      [
        [a, c],
        [b, c],
        [b, d],
      ],
      [
        [a, c],
        [b, d],
        [a, d],
      ],
    ];
  } else {
    return [];
  }

  const result: TetraTriangle[] = [];
  for (const triangleEdges of edges) {
    const vertices = triangleEdges.map((edge) =>
      edgeVertex(edge, tetrahedron, cornerIndices, isoValue, grid, cache),
    ) as [CachedVertex, CachedVertex, CachedVertex];
    if (new Set(vertices.map((vertex) => vertex.id)).size !== 3) continue;
    result.push({ vertices, outward });
  }
  return result;
}

function edgeVertex(
  edge: Edge,
  tetrahedron: readonly [number, number, number, number],
  cornerIndices: readonly number[],
  isoValue: number,
  grid: SampleGrid,
  cache: Map<string, CachedVertex>,
): CachedVertex {
  const localA = edge[0];
  const localB = edge[1];
  const cellA = tetrahedron[localA] as number;
  const cellB = tetrahedron[localB] as number;
  const sampleA = cornerIndices[cellA] as number;
  const sampleB = cornerIndices[cellB] as number;
  const low = Math.min(sampleA, sampleB);
  const high = Math.max(sampleA, sampleB);
  const valueLow = grid.values[low] as number;
  const valueHigh = grid.values[high] as number;
  const difference = valueHigh - valueLow;
  let t = Math.abs(difference) <= EPSILON ? 0.5 : (isoValue - valueLow) / difference;
  t = Math.min(1, Math.max(0, t));

  if (t <= EPSILON) {
    return sampleVertex(low, grid, cache);
  }
  if (1 - t <= EPSILON) {
    return sampleVertex(high, grid, cache);
  }

  const key = `e:${low}:${high}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  const position = lerpVec3(grid.positions[low] as Vec3, grid.positions[high] as Vec3, t);
  const normalLow = grid.normals[low] as Vec3;
  const normalHigh = grid.normals[high] as Vec3;
  const normal = interpolateNormal(normalLow, normalHigh, t);
  const vertex = { id: key, position, normal };
  cache.set(key, vertex);
  return vertex;
}

function sampleVertex(
  index: number,
  grid: SampleGrid,
  cache: Map<string, CachedVertex>,
): CachedVertex {
  const key = `s:${index}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const vertex = {
    id: key,
    position: grid.positions[index] as Vec3,
    normal: grid.normals[index] as Vec3,
  };
  cache.set(key, vertex);
  return vertex;
}

function interpolateNormal(a: Vec3, b: Vec3, t: number): Vec3 {
  if (!isNonZeroFinite(a) || !isNonZeroFinite(b)) return [0, 0, 0];
  return normalize(lerpVec3(a, b, t)) ?? [0, 0, 0];
}

function isNonZeroFinite(v: Vec3): boolean {
  return (
    Number.isFinite(v[0]) &&
    Number.isFinite(v[1]) &&
    Number.isFinite(v[2]) &&
    (v[0] !== 0 || v[1] !== 0 || v[2] !== 0)
  );
}

function emitTriangle(
  vertices: readonly [CachedVertex, CachedVertex, CachedVertex],
  outward: Vec3,
  positions: number[],
  normals: number[],
): boolean {
  let [v0, v1, v2] = vertices;
  let [n0, n1, n2] = [v0.normal, v1.normal, v2.normal];
  const crossValue = cross(subtract(v1.position, v0.position), subtract(v2.position, v0.position));
  if (dot(crossValue, outward) < 0) {
    [v1, v2] = [v2, v1];
    [n1, n2] = [n2, n1];
  }

  for (const [position, normal] of [
    [v0.position, n0],
    [v1.position, n1],
    [v2.position, n2],
  ] as const) {
    if (!isFloat32Finite(position) || !isFloat32Finite(normal)) return false;
    positions.push(position[0], position[1], position[2]);
    normals.push(normal[0], normal[1], normal[2]);
  }
  return true;
}

interface SamplingFailure {
  readonly ok: false;
  readonly code: string;
  readonly message: string;
}

type SamplingResult = { readonly ok: true; readonly value: SampleGrid } | SamplingFailure;

function sampleGrid(field: ScalarField): SamplingResult {
  const { bounds, resolution } = field;
  const [rx, ry, rz] = resolution;
  const nx = rx + 1;
  const ny = ry + 1;
  const nz = rz + 1;
  const count = nx * ny * nz;
  const values = new Float64Array(count);
  const positions: Vec3[] = new Array(count);
  const normals: Vec3[] = new Array(count);

  for (let iz = 0; iz < nz; iz++) {
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        const index = ix + nx * (iy + ny * iz);
        const x = sampleCoordinate(bounds.min[0], bounds.max[0], ix, rx);
        const y = sampleCoordinate(bounds.min[1], bounds.max[1], iy, ry);
        const z = sampleCoordinate(bounds.min[2], bounds.max[2], iz, rz);
        positions[index] = [x, y, z];
        let value: number;
        let gradient: Vec3;
        try {
          value = field.valueAt(x, y, z);
          gradient = field.gradientAt(x, y, z);
        } catch (error) {
          return {
            ok: false,
            code: 'ISO-E004',
            message: error instanceof Error ? error.message : 'Field evaluation failed',
          };
        }
        if (
          typeof value !== 'number' ||
          !Number.isFinite(value) ||
          !Array.isArray(gradient) ||
          gradient.length !== 3 ||
          !Number.isFinite(gradient[0]) ||
          !Number.isFinite(gradient[1]) ||
          !Number.isFinite(gradient[2])
        ) {
          return { ok: false, code: 'ISO-E004', message: 'Non-finite field sample or gradient' };
        }
        values[index] = value;
        const outward: Vec3 = [-gradient[0], -gradient[1], -gradient[2]];
        normals[index] = normalize(outward) ?? [0, 0, 0];
      }
    }
  }

  return {
    ok: true,
    value: {
      values,
      positions,
      normals,
      nx,
      ny,
      nz,
      resolution,
      bounds,
    },
  };
}

function sampleCoordinate(min: number, max: number, index: number, count: number): number {
  return min + ((max - min) * index) / count;
}

function isValidField(field: unknown): field is ScalarField {
  if (typeof field !== 'object' || field === null) return false;
  const record = field as Record<string, unknown>;
  if (typeof record.valueAt !== 'function' || typeof record.gradientAt !== 'function') {
    return false;
  }
  const bounds = record.bounds;
  if (typeof bounds !== 'object' || bounds === null) return false;
  const boundsRecord = bounds as Record<string, unknown>;
  if (!isValidVec3(boundsRecord.min) || !isValidVec3(boundsRecord.max)) return false;
  const min = boundsRecord.min as number[];
  const max = boundsRecord.max as number[];
  for (let axis = 0; axis < 3; axis++) {
    if (!((min[axis] as number) < (max[axis] as number))) return false;
  }
  const resolution = record.resolution;
  if (!Array.isArray(resolution) || resolution.length !== 3) return false;
  for (const entry of resolution) {
    if (typeof entry !== 'number' || !Number.isInteger(entry) || entry < 1) return false;
  }
  return true;
}

function isValidVec3(value: unknown): boolean {
  if (!Array.isArray(value) || value.length !== 3) return false;
  return value.every((entry) => typeof entry === 'number' && Number.isFinite(entry));
}

function isFloat32Finite(values: Vec3): boolean {
  return (
    Number.isFinite(Math.fround(values[0])) &&
    Number.isFinite(Math.fround(values[1])) &&
    Number.isFinite(Math.fround(values[2]))
  );
}

function centroid(points: readonly Vec3[]): Vec3 {
  if (points.length === 0) return [0, 0, 0];
  let x = 0;
  let y = 0;
  let z = 0;
  for (const point of points) {
    x += point[0];
    y += point[1];
    z += point[2];
  }
  return [x / points.length, y / points.length, z / points.length];
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(v: Vec3): Vec3 | null {
  const size = Math.hypot(v[0], v[1], v[2]);
  if (!Number.isFinite(size) || size === 0) return null;
  return [v[0] / size, v[1] / size, v[2] / size];
}

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function failure<T>(code: string, message: string): IsoResult<T> {
  const diagnostic: IsoDiagnostic = { code, message };
  return { ok: false, value: null, diagnostics: [diagnostic] };
}
