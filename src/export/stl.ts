import type { GeometryBuffers } from '../geometry/index.js';
import { ExportError } from './types.js';

const HEADER_TEXT = 'Exported from modeler.js [https://www.github.com/meanderix/modeler]';
const HEADER_BYTES = 80;
const COUNT_BYTES = 4;
const FACET_BYTES = 50;
const FLOATS_PER_VERTEX = 4;
const FLOATS_PER_TRIANGLE = FLOATS_PER_VERTEX * 3;
const MAX_TRIANGLES = 0xffffffff;

export function exportSTL(buffers: GeometryBuffers): Uint8Array {
  const positions = (buffers as { readonly positions?: Float32Array } | null | undefined)
    ?.positions;
  if (positions === undefined || positions === null || typeof positions.length !== 'number') {
    throw new ExportError('EXP-E001', 'GeometryBuffers.positions is required');
  }

  const floatCount = positions.length;
  if (
    !Number.isSafeInteger(floatCount) ||
    floatCount < 0 ||
    floatCount % FLOATS_PER_TRIANGLE !== 0
  ) {
    throw new ExportError(
      'EXP-E001',
      `positions length ${floatCount} is not a multiple of ${FLOATS_PER_TRIANGLE}`,
    );
  }

  const triangleCount = floatCount / FLOATS_PER_TRIANGLE;
  if (triangleCount > MAX_TRIANGLES) {
    throw new ExportError('EXP-E003', `triangle count ${triangleCount} exceeds uint32 range`);
  }

  let output: Uint8Array;
  try {
    output = new Uint8Array(HEADER_BYTES + COUNT_BYTES + triangleCount * FACET_BYTES);
  } catch {
    throw new ExportError(
      'EXP-E003',
      `STL output for ${triangleCount} triangles cannot be allocated`,
    );
  }
  for (let i = 0; i < HEADER_TEXT.length; i++) {
    output[i] = HEADER_TEXT.charCodeAt(i);
  }
  const view = new DataView(output.buffer);
  view.setUint32(HEADER_BYTES, triangleCount, true);

  let offset = HEADER_BYTES + COUNT_BYTES;
  for (let triangle = 0; triangle < triangleCount; triangle++) {
    const base = triangle * FLOATS_PER_TRIANGLE;
    const a = readVertex(positions, base);
    const b = readVertex(positions, base + FLOATS_PER_VERTEX);
    const c = readVertex(positions, base + FLOATS_PER_VERTEX * 2);

    const normal = facetNormal(a, b, c);
    offset = writeVec3(view, offset, normal);
    offset = writeVec3(view, offset, a);
    offset = writeVec3(view, offset, b);
    offset = writeVec3(view, offset, c);
    view.setUint16(offset, 0, true);
    offset += 2;
  }

  return output;
}

function readVertex(positions: Float32Array, base: number): readonly [number, number, number] {
  const x = readComponent(positions, base);
  const y = readComponent(positions, base + 1);
  const z = readComponent(positions, base + 2);
  readComponent(positions, base + 3);
  return [x, y, z];
}

function readComponent(positions: Float32Array, index: number): number {
  const value = positions[index];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ExportError('EXP-E001', `Non-finite position component at index ${index}`);
  }
  return value;
}

function facetNormal(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  c: readonly [number, number, number],
): readonly [number, number, number] {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const acx = c[0] - a[0];
  const acy = c[1] - a[1];
  const acz = c[2] - a[2];

  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (length === 0 || !Number.isFinite(length)) return [0, 0, 0];
  return [nx / length, ny / length, nz / length];
}

function writeVec3(
  view: DataView,
  offset: number,
  value: readonly [number, number, number],
): number {
  view.setFloat32(offset, value[0], true);
  view.setFloat32(offset + 4, value[1], true);
  view.setFloat32(offset + 8, value[2], true);
  return offset + 12;
}
