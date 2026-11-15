import type { GeometryBuffers } from '../../../src/geometry/index.js';

export type Vec3 = readonly [number, number, number];

export interface StlFacet {
  readonly normal: Vec3;
  readonly vertices: readonly [Vec3, Vec3, Vec3];
  readonly attribute: number;
}

export interface ParsedStl {
  readonly header: string;
  readonly count: number;
  readonly facets: readonly StlFacet[];
}

export function geometry(vertices: readonly Vec3[]): GeometryBuffers {
  const positions = new Float32Array(vertices.length * 4);
  const normals = new Float32Array(vertices.length * 3);
  const colors = new Float32Array(vertices.length * 4);
  const weights = new Float32Array(vertices.length * 4);
  const bones = new Uint16Array(vertices.length);
  vertices.forEach((vertex, index) => {
    positions.set([vertex[0], vertex[1], vertex[2], 1], index * 4);
    colors.fill(1, index * 4, index * 4 + 4);
  });
  return { positions, normals, colors, weights, bones };
}

export function parseStl(bytes: Uint8Array): ParsedStl {
  if (bytes.length < 84) throw new Error(`STL too short: ${bytes.length}`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(80, true);
  const expected = 84 + count * 50;
  if (bytes.length !== expected)
    throw new Error(`STL length ${bytes.length}, expected ${expected}`);

  let header = '';
  for (let i = 0; i < 80 && bytes[i] !== 0; i++) header += String.fromCharCode(bytes[i] ?? 0);

  const facets: StlFacet[] = [];
  let offset = 84;
  for (let i = 0; i < count; i++) {
    const normal = readVec3(view, offset);
    offset += 12;
    const a = readVec3(view, offset);
    offset += 12;
    const b = readVec3(view, offset);
    offset += 12;
    const c = readVec3(view, offset);
    offset += 12;
    const attribute = view.getUint16(offset, true);
    offset += 2;
    facets.push({ normal, vertices: [a, b, c], attribute });
  }
  return { header, count, facets };
}

function readVec3(view: DataView, offset: number): Vec3 {
  return [
    view.getFloat32(offset, true),
    view.getFloat32(offset + 4, true),
    view.getFloat32(offset + 8, true),
  ];
}

export interface PngChunk {
  readonly type: string;
  readonly data: Uint8Array;
}

export interface ParsedPng {
  readonly signature: readonly number[];
  readonly chunks: readonly PngChunk[];
  readonly width: number;
  readonly height: number;
  readonly bitDepth: number;
  readonly colorType: number;
  readonly compression: number;
  readonly filter: number;
  readonly interlace: number;
}

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export function parsePng(bytes: Uint8Array): ParsedPng {
  const signature = Array.from(bytes.subarray(0, 8));
  if (signature.some((value, index) => value !== SIGNATURE[index])) {
    throw new Error(`bad PNG signature: ${signature.join(',')}`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: PngChunk[] = [];
  let offset = 8;
  while (offset < bytes.length) {
    const length = view.getUint32(offset, false);
    const type = String.fromCharCode(
      bytes[offset + 4] ?? 0,
      bytes[offset + 5] ?? 0,
      bytes[offset + 6] ?? 0,
      bytes[offset + 7] ?? 0,
    );
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    const expectedCrc = view.getUint32(offset + 8 + length, false);
    const actualCrc = crc32(bytes.subarray(offset + 4, offset + 8 + length));
    if (actualCrc !== expectedCrc) {
      throw new Error(`bad CRC for ${type}: ${actualCrc} != ${expectedCrc}`);
    }
    chunks.push({ type, data });
    offset += 12 + length;
    if (type === 'IEND') break;
  }
  const ihdr = chunks.find((chunk) => chunk.type === 'IHDR');
  if (ihdr === undefined || ihdr.data.length !== 13) throw new Error('missing IHDR');
  const header = new DataView(ihdr.data.buffer, ihdr.data.byteOffset, ihdr.data.byteLength);
  return {
    signature,
    chunks,
    width: header.getUint32(0, false),
    height: header.getUint32(4, false),
    bitDepth: ihdr.data[8] ?? 0,
    colorType: ihdr.data[9] ?? 0,
    compression: ihdr.data[10] ?? 0,
    filter: ihdr.data[11] ?? 0,
    interlace: ihdr.data[12] ?? 0,
  };
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) === 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function imageData(width: number, height: number): Uint8Array {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      data[offset] = x % 256;
      data[offset + 1] = y % 256;
      data[offset + 2] = (x + y) % 256;
      data[offset + 3] = 255;
    }
  }
  return data;
}
