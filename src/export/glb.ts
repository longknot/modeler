import type { GeometryBuffers } from '../geometry/index.js';
import { LEGACY_MATERIAL_ID, type SurfaceMaterial } from '../materials/index.js';
import { tintColor } from '../render/color-tints.js';
import { validateGeometry } from '../render/validation.js';
import { ExportError } from './types.js';

const STRIDE = 28;
const HEADER = 12 + 8 + 8;
export function glbLength(json: number, binary: number): number {
  const length = HEADER + json + binary;
  if (length > 0xffffffff) throw new ExportError('EXP-E003', 'GLB exceeds the uint32 length limit');
  return length;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function surface(material: SurfaceMaterial | undefined, blend: boolean) {
  return {
    doubleSided: true,
    alphaMode: blend ? 'BLEND' : 'OPAQUE',
    pbrMetallicRoughness: {
      baseColorFactor: [...(material?.baseColor ?? [1, 1, 1]), 1],
      metallicFactor: material?.metallicity ?? 0,
      roughnessFactor: 1 - (material?.glossiness ?? 0),
    },
    emissiveFactor: material?.emission.map(clamp) ?? [0, 0, 0],
  };
}

interface Group {
  count: number;
  start: number;
  cursor: number;
  blend: boolean;
}

/** One contiguous index range per material, stable even for interleaved draw order. */
function groupsFor(mesh: GeometryBuffers) {
  const groups = new Map<number, Group>();
  for (let triangle = 0; triangle < mesh.bones.length / 3; triangle++) {
    const id = mesh.materialIds?.[triangle] ?? LEGACY_MATERIAL_ID;
    let group = groups.get(id);
    if (!group) {
      group = { count: 0, start: 0, cursor: 0, blend: false };
      groups.set(id, group);
    }
    group.count += 3;
  }
  let offset = 0;
  for (const group of groups.values()) {
    group.start = group.cursor = offset;
    offset += group.count * 4;
  }
  return groups;
}

/** Intern packed bytes, including normal and color seams. The next free record
 * doubles as scratch space. One-based slots leave zero available for empty. */
function vertexTable(capacity: number) {
  const data = new DataView(new ArrayBuffer(capacity * STRIDE));
  const words = new Uint32Array(data.buffer);
  const slots = new Uint32Array(2 ** Math.ceil(Math.log2(capacity * 1.5)));
  const mask = slots.length - 1;
  let count = 0;
  function intern() {
    const start = count * 7;
    let hash = 0x811c9dc5;
    for (let i = 0; i < 7; i++) hash = Math.imul(hash ^ (words[start + i] ?? 0), 0x01000193);
    let slot = (hash ^ (hash >>> 16)) & mask;
    for (;;) {
      const entry = slots[slot] ?? 0;
      if (!entry) {
        slots[slot] = count + 1;
        return count++;
      }
      const other = (entry - 1) * 7;
      let i = 0;
      while (i < 7 && words[other + i] === words[start + i]) i++;
      if (i === 7) return entry - 1;
      slot = (slot + 1) & mask;
    }
  }
  return {
    data,
    intern,
    get count() {
      return count;
    },
  };
}

function pack(mesh: GeometryBuffers) {
  const { positions, normals, colors, weights, bones } = mesh;
  const groups = groupsFor(mesh);
  const vertices = vertexTable(bones.length);
  const indices = new DataView(new ArrayBuffer(bones.length * 4));
  const min = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  const max = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  const { data } = vertices;
  for (let triangle = 0; triangle < bones.length / 3; triangle++) {
    const id = mesh.materialIds?.[triangle] ?? LEGACY_MATERIAL_ID;
    const group = groups.get(id);
    if (!group) throw new ExportError('EXP-E001', 'Missing GLB material group');
    for (let vertex = triangle * 3; vertex < triangle * 3 + 3; vertex++) {
      const p = vertex * 4;
      const n = vertex * 3;
      const offset = vertices.count * STRIDE;
      const length = Math.hypot(normals[n] ?? 0, normals[n + 1] ?? 0, normals[n + 2] ?? 0);
      const rgb =
        id === LEGACY_MATERIAL_ID
          ? tintColor(
              [colors[p] ?? 0, colors[p + 1] ?? 0, colors[p + 2] ?? 0],
              weights[p + 2] ?? 0,
              weights[p + 3] ?? 0,
            )
          : [1, 1, 1];
      for (let axis = 0; axis < 3; axis++) {
        const x = positions[p + axis] ?? 0;
        min[axis] = Math.min(min[axis] ?? Number.POSITIVE_INFINITY, x);
        max[axis] = Math.max(max[axis] ?? Number.NEGATIVE_INFINITY, x);
        data.setFloat32(offset + axis * 4, x, true);
        data.setFloat32(
          offset + 12 + axis * 4,
          length ? (normals[n + axis] ?? 0) / length : Number(axis === 2),
          true,
        );
        data.setUint8(offset + 24 + axis, Math.round(255 * clamp(rgb[axis] ?? 0)));
      }
      const alpha = Math.round(255 * clamp(1 + (colors[p + 3] ?? 0)));
      data.setUint8(offset + 27, alpha);
      if (alpha < 255) group.blend = true;
      indices.setUint32(group.cursor, vertices.intern(), true);
      group.cursor += 4;
    }
  }
  const count = vertices.count;
  const records = new Uint8Array(data.buffer, 0, count * STRIDE);
  const ordered = Array.from(groups);
  const binary = records.length + indices.byteLength;
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [
      {
        primitives: ordered.map((_, i) => ({
          attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 },
          indices: 3 + i,
          material: i,
        })),
      },
    ],
    materials: ordered.map(([id, group]) => surface(mesh.materials?.[id], group.blend)),
    buffers: [{ byteLength: binary }],
    bufferViews: [
      { buffer: 0, byteLength: records.length, byteStride: STRIDE, target: 34962 },
      { buffer: 0, byteOffset: records.length, byteLength: indices.byteLength, target: 34963 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count, type: 'VEC3', min, max },
      { bufferView: 0, byteOffset: 12, componentType: 5126, count, type: 'VEC3' },
      { bufferView: 0, byteOffset: 24, componentType: 5121, count, type: 'VEC4', normalized: true },
      ...ordered.map(([, group]) => ({
        bufferView: 1,
        byteOffset: group.start,
        componentType: 5125,
        count: group.count,
        type: 'SCALAR',
      })),
    ],
  };
  return { json, records, indices: new Uint8Array(indices.buffer), binary };
}

function encode(mesh: GeometryBuffers) {
  const { json, records, indices, binary } = pack(mesh);
  const text = new TextEncoder().encode(JSON.stringify(json));
  const padded = Math.ceil(text.length / 4) * 4;
  const bytes = new Uint8Array(glbLength(padded, binary));
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, bytes.length, true);
  view.setUint32(12, padded, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.set(text, 20);
  bytes.fill(0x20, 20 + text.length, 20 + padded);
  view.setUint32(20 + padded, binary, true);
  view.setUint32(24 + padded, 0x004e4942, true);
  bytes.set(records, HEADER + padded);
  bytes.set(indices, HEADER + padded + records.length);
  return bytes;
}

/** Encode a baked, world-space triangle snapshot as a self-contained static GLB. */
export function exportGLB(geometry: GeometryBuffers): Uint8Array {
  let mesh: GeometryBuffers;
  try {
    mesh = validateGeometry(geometry, null, 1);
  } catch (error) {
    throw new ExportError('EXP-E001', error instanceof Error ? error.message : 'Invalid geometry');
  }
  if (!mesh.bones.length || mesh.bones.length % 3 !== 0)
    throw new ExportError('EXP-E001', 'GLB requires complete, nonempty triangles');
  glbLength(0, mesh.bones.length * 4);
  try {
    return encode(mesh);
  } catch (error) {
    if (error instanceof RangeError)
      throw new ExportError('EXP-E003', 'Unable to allocate GLB data');
    throw error;
  }
}
