export type MeshFormat = 'obj' | 'stl';
export interface MeshData {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs?: Float32Array;
}
export type MeshResources = Readonly<Record<string, MeshData>>;
export interface MeshDiagnostic {
  readonly code: string;
  readonly message: string;
  readonly line?: number;
}
export type MeshParseResult =
  | { readonly ok: true; readonly mesh: MeshData; readonly diagnostics: readonly [] }
  | { readonly ok: false; readonly mesh: null; readonly diagnostics: readonly [MeshDiagnostic] };
export const MAX_MESH_TRIANGLES = 100000;
export const MAX_MESH_TOTAL_TRIANGLES = 200000;
export class MeshError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'MeshError';
  }
}
export type V3 = readonly [number, number, number];
export function reject(message: string, code = 'MSH-E001'): never {
  throw new MeshError(code, message);
}
export function coordinate(value: number): number {
  if (!Number.isFinite(Math.fround(value)) || Math.abs(value) > 1e6)
    reject('Mesh coordinate/UV exceeds finite Float32 ±1e6', 'MSH-E002');
  return Math.fround(value);
}
export function unit(normal: V3, code = 'MSH-E001'): V3 {
  const length = Math.hypot(...normal);
  if (!Number.isFinite(length) || length === 0) reject('Mesh normal is zero or nonfinite', code);
  return [normal[0] / length, normal[1] / length, normal[2] / length];
}
export function faceNormal(a: V3, b: V3, c: V3, code = 'MSH-E001'): V3 {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return unit(
    [
      (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0),
      (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0),
      (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0),
    ],
    code,
  );
}
export function snapshotMeshResources(value: MeshResources): MeshResources {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length > 16)
    reject('Expected at most16 named mesh resources', 'MSH-E002');
  const result: Record<string, MeshData> = Object.create(null);
  let triangles = 0;
  for (const [name, mesh] of Object.entries(value)) {
    if (
      !name ||
      name.length > 256 ||
      !mesh ||
      typeof mesh !== 'object' ||
      Object.keys(mesh).some((key) => !['positions', 'normals', 'uvs'].includes(key)) ||
      !(mesh.positions instanceof Float32Array) ||
      !(mesh.normals instanceof Float32Array) ||
      mesh.positions.length < 9 ||
      mesh.positions.length % 9 !== 0 ||
      mesh.normals.length !== mesh.positions.length ||
      (mesh.uvs !== undefined &&
        (!(mesh.uvs instanceof Float32Array) ||
          mesh.uvs.length !== (mesh.positions.length / 3) * 2))
    )
      reject(`Invalid mesh resource ${name}`, 'MSH-E002');
    const count = mesh.positions.length / 9;
    triangles += count;
    if (count > MAX_MESH_TRIANGLES || triangles > MAX_MESH_TOTAL_TRIANGLES)
      reject('Mesh triangle budget exceeded', 'MSH-E002');
    const positions = mesh.positions.slice();
    const normals = mesh.normals.slice();
    const uvs = mesh.uvs?.slice();
    for (const p of positions) coordinate(p);
    if (uvs) for (const uv of uvs) coordinate(uv);
    for (let i = 0; i < normals.length; i += 3) {
      const n = unit([normals[i] ?? 0, normals[i + 1] ?? 0, normals[i + 2] ?? 0], 'MSH-E002');
      normals.set(n, i);
    }
    for (let i = 0; i < positions.length; i += 9)
      faceNormal(
        [positions[i] ?? 0, positions[i + 1] ?? 0, positions[i + 2] ?? 0],
        [positions[i + 3] ?? 0, positions[i + 4] ?? 0, positions[i + 5] ?? 0],
        [positions[i + 6] ?? 0, positions[i + 7] ?? 0, positions[i + 8] ?? 0],
        'MSH-E002',
      );
    result[name] = { positions, normals, ...(uvs ? { uvs } : {}) };
  }
  return result;
}
export const numeric = (token: string | undefined): number => {
  if (token === undefined || !/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(token))
    reject('Invalid mesh number');
  const value = Number(token);
  if (!Number.isFinite(value)) reject('Nonfinite mesh number');
  return value;
};
