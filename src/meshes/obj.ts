import earcut from 'earcut';
import {
  MAX_MESH_TRIANGLES,
  type MeshData,
  type V3,
  coordinate,
  faceNormal,
  numeric,
  reject,
  unit,
} from './data.js';
type V2 = readonly [number, number];
interface Corner {
  p: V3;
  uv?: V2;
  n?: V3;
}
const orient = (a: V2, b: V2, c: V2) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function intersects(a: V2, b: V2, c: V2, d: V2) {
  const abC = orient(a, b, c);
  const abD = orient(a, b, d);
  const cdA = orient(c, d, a);
  const cdB = orient(c, d, b);
  const on = (p: V2, q: V2, r: V2) =>
    r[0] >= Math.min(p[0], q[0]) &&
    r[0] <= Math.max(p[0], q[0]) &&
    r[1] >= Math.min(p[1], q[1]) &&
    r[1] <= Math.max(p[1], q[1]);
  return (
    (abC * abD < 0 && cdA * cdB < 0) ||
    (abC === 0 && on(a, b, c)) ||
    (abD === 0 && on(a, b, d)) ||
    (cdA === 0 && on(c, d, a)) ||
    (cdB === 0 && on(c, d, b))
  );
}
function polygon(corners: Corner[]): { indices: number[]; normal: V3 } {
  const points = corners.map((c) => c.p);
  if (new Set(points.map((p) => p.join(','))).size !== points.length)
    reject('OBJ face repeats a position');
  const normal = [0, 0, 0];
  for (let i = 0; i < points.length; i++) {
    const a = points[i] as V3;
    const b = points[(i + 1) % points.length] as V3;
    normal[0] = (normal[0] ?? 0) + (a[1] - b[1]) * (a[2] + b[2]);
    normal[1] = (normal[1] ?? 0) + (a[2] - b[2]) * (a[0] + b[0]);
    normal[2] = (normal[2] ?? 0) + (a[0] - b[0]) * (a[1] + b[1]);
  }
  const n = unit(normal as unknown as V3);
  let drop = 0;
  for (let i = 1; i < 3; i++) if (Math.abs(n[i] ?? 0) > Math.abs(n[drop] ?? 0)) drop = i;
  const extent = Math.max(
    ...[0, 1, 2].map(
      (axis) =>
        Math.max(...points.map((p) => p[axis] ?? 0)) - Math.min(...points.map((p) => p[axis] ?? 0)),
    ),
  );
  const first = points[0] as V3;
  for (const p of points)
    if (
      Math.abs((p[0] - first[0]) * n[0] + (p[1] - first[1]) * n[1] + (p[2] - first[2]) * n[2]) >
      1e-5 * extent
    )
      reject('OBJ face is nonplanar');
  const projected = points.map((p) => p.filter((_, i) => i !== drop) as unknown as V2);
  let area = 0;
  for (let i = 0; i < projected.length; i++) {
    const a = projected[i] as V2;
    const b = projected[(i + 1) % projected.length] as V2;
    const c = projected[(i + 2) % projected.length] as V2;
    area += a[0] * b[1] - a[1] * b[0];
    if (orient(a, b, c) === 0 && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0)
      reject('OBJ face backtracks');
    for (let j = i + 1; j < projected.length; j++) {
      if (j === (i + 1) % projected.length || i === (j + 1) % projected.length) continue;
      if (intersects(a, b, projected[j] as V2, projected[(j + 1) % projected.length] as V2))
        reject('OBJ face self-intersects');
    }
  }
  area = Math.abs(area) / 2;
  if (area === 0) reject('OBJ face has zero area');
  const indices = corners.length === 3 ? [0, 1, 2] : earcut(projected.flat());
  let emittedArea = 0;
  for (let i = 0; i < indices.length; i += 3)
    emittedArea +=
      Math.abs(
        orient(
          projected[indices[i] ?? 0] as V2,
          projected[indices[i + 1] ?? 0] as V2,
          projected[indices[i + 2] ?? 0] as V2,
        ),
      ) / 2;
  if (
    indices.length === 0 ||
    Math.abs(emittedArea - area) > Math.max(1e-12 * extent * extent, 1e-8 * area)
  )
    reject('OBJ triangulation did not cover face');
  return { indices, normal: n };
}
function index(token: string | undefined, count: number): number {
  if (token === undefined || !/^[-+]?\d+$/.test(token)) reject('Invalid OBJ index');
  const value = Number(token);
  if (!Number.isSafeInteger(value) || value === 0) reject('OBJ indices must be nonzero integers');
  const resolved = value < 0 ? count + value : value - 1;
  if (resolved < 0 || resolved >= count) reject('OBJ index is out of range or forward-referenced');
  return resolved;
}
export function decodeOBJ(text: string): MeshData {
  const vertices: V3[] = [];
  const normals: V3[] = [];
  const texcoords: V2[] = [];
  const positions: number[] = [];
  const outNormals: number[] = [];
  const uvs: number[] = [];
  let hasUV: boolean | undefined;
  let records = 0;
  for (const [lineIndex, line] of text
    .replace(/\\[ \t]*\r?\n/g, ' ')
    .split(/\r?\n/)
    .entries()) {
    const fields = line.split('#')[0]?.trim().split(/\s+/) ?? [];
    const tag = fields.shift();
    if (!tag) continue;
    try {
      if (['v', 'vn', 'vt'].includes(tag) && ++records > 900000)
        reject('OBJ record budget exceeded', 'MSH-E002');
      if (tag === 'v') {
        if (fields.length !== 3 && fields.length !== 4)
          reject('OBJ v needs xyz and optional w; vertex colors unsupported');
        const w = fields.length === 4 ? numeric(fields[3]) : 1;
        if (w === 0) reject('OBJ homogeneous w must be nonzero');
        vertices.push([
          coordinate(numeric(fields[0]) / w),
          coordinate(numeric(fields[1]) / w),
          coordinate(numeric(fields[2]) / w),
        ]);
      } else if (tag === 'vn') {
        if (fields.length !== 3) reject('OBJ vn needs xyz');
        normals.push(unit([numeric(fields[0]), numeric(fields[1]), numeric(fields[2])]));
      } else if (tag === 'vt') {
        if (
          fields.length < 1 ||
          fields.length > 3 ||
          (fields.length === 3 && numeric(fields[2]) !== 0)
        )
          reject('Only 2D OBJ texture coordinates are supported');
        texcoords.push([
          coordinate(numeric(fields[0])),
          coordinate(fields.length >= 2 ? numeric(fields[1]) : 0),
        ]);
      } else if (tag === 'f') {
        if (fields.length < 3 || fields.length > 256) reject('OBJ faces require3..256 corners');
        const corners = fields.map((field) => {
          const parts = field.split('/');
          if (
            parts.length > 3 ||
            parts[0] === '' ||
            (parts.length === 2 && !parts[1]) ||
            (parts.length === 3 && !parts[2])
          )
            reject('Invalid OBJ face reference');
          const corner: Corner = {
            p: vertices[index(parts[0], vertices.length)] as V3,
            ...(parts[1] ? { uv: texcoords[index(parts[1], texcoords.length)] as V2 } : {}),
            ...(parts[2] ? { n: normals[index(parts[2], normals.length)] as V3 } : {}),
          };
          if (hasUV === undefined) hasUV = corner.uv !== undefined;
          if (hasUV !== (corner.uv !== undefined))
            reject('OBJ must have UVs on every corner or none');
          return corner;
        });
        const face = polygon(corners);
        if (positions.length / 9 + face.indices.length / 3 > MAX_MESH_TRIANGLES)
          reject('Mesh triangle budget exceeded', 'MSH-E002');
        for (let i = 0; i < face.indices.length; i += 3) {
          let triangle = [
            corners[face.indices[i] ?? 0],
            corners[face.indices[i + 1] ?? 0],
            corners[face.indices[i + 2] ?? 0],
          ] as [Corner, Corner, Corner];
          let normal = faceNormal(triangle[0].p, triangle[1].p, triangle[2].p);
          if (
            normal[0] * face.normal[0] + normal[1] * face.normal[1] + normal[2] * face.normal[2] <
            0
          ) {
            triangle = [triangle[0], triangle[2], triangle[1]];
            normal = faceNormal(triangle[0].p, triangle[1].p, triangle[2].p);
          }
          for (const corner of triangle) {
            positions.push(...corner.p);
            outNormals.push(...(corner.n ?? normal));
            if (hasUV) uvs.push(...(corner.uv ?? [0, 0]));
          }
        }
      } else if (!['o', 'g', 's', 'usemtl', 'mtllib'].includes(tag))
        reject(`Unsupported OBJ record ${tag}`);
    } catch (error) {
      if (error instanceof Error) error.message = `Line ${lineIndex + 1}: ${error.message}`;
      throw error;
    }
  }
  if (!positions.length) reject('Mesh contains no triangles');
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(outNormals),
    ...(hasUV ? { uvs: Float32Array.from(uvs) } : {}),
  };
}
