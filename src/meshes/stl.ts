import {
  MAX_MESH_TRIANGLES,
  type MeshData,
  type V3,
  coordinate,
  faceNormal,
  numeric,
  reject,
} from './data.js';
export function decodeSTL(bytes: Uint8Array): MeshData {
  const positions: number[] = [];
  const normals: number[] = [];
  const emit = (points: readonly V3[]) => {
    if (positions.length / 9 >= MAX_MESH_TRIANGLES)
      reject('Mesh triangle budget exceeded', 'MSH-E002');
    const normal = faceNormal(points[0] as V3, points[1] as V3, points[2] as V3);
    for (const point of points) {
      positions.push(...point);
      normals.push(...normal);
    }
  };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = bytes.length >= 84 ? view.getUint32(80, true) : -1;
  if (count >= 0 && bytes.length === 84 + count * 50) {
    if (count > MAX_MESH_TRIANGLES) reject('Mesh triangle budget exceeded', 'MSH-E002');
    for (let i = 0; i < count; i++) {
      const offset = 84 + i * 50;
      for (let n = 0; n < 3; n++)
        if (!Number.isFinite(view.getFloat32(offset + n * 4, true)))
          reject('STL normal is nonfinite');
      const points: V3[] = [];
      for (let v = 0; v < 3; v++)
        points.push([
          coordinate(view.getFloat32(offset + 12 + v * 12, true)),
          coordinate(view.getFloat32(offset + 16 + v * 12, true)),
          coordinate(view.getFloat32(offset + 20 + v * 12, true)),
        ]);
      emit(points);
    }
  } else {
    const lines = new TextDecoder('utf-8', { fatal: true })
      .decode(bytes)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (
      !/^solid(?:\s.*)?$/i.test(lines[0] ?? '') ||
      !/^endsolid(?:\s.*)?$/i.test(lines.at(-1) ?? '')
    )
      reject('Expected ASCII solid/endsolid or exact binary STL length');
    const tokens = lines.slice(1, -1).join(' ').trim().split(/\s+/);
    let i = 0;
    if (tokens.length === 1 && tokens[0] === '') reject('Mesh contains no triangles');
    const keyword = (expected: string) => {
      if (tokens[i++]?.toLowerCase() !== expected) reject(`Expected STL ${expected}`);
    };
    while (i < tokens.length) {
      keyword('facet');
      keyword('normal');
      for (let n = 0; n < 3; n++) numeric(tokens[i++]);
      keyword('outer');
      keyword('loop');
      const points: V3[] = [];
      for (let v = 0; v < 3; v++) {
        keyword('vertex');
        points.push([
          coordinate(numeric(tokens[i++])),
          coordinate(numeric(tokens[i++])),
          coordinate(numeric(tokens[i++])),
        ]);
      }
      keyword('endloop');
      keyword('endfacet');
      emit(points);
    }
  }
  if (!positions.length) reject('Mesh contains no triangles');
  return { positions: Float32Array.from(positions), normals: Float32Array.from(normals) };
}
