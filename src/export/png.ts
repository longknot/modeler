import { ExportError, type PngCaptureSource } from './types.js';

const PNG_SIGNATURE = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
const MAX_DIMENSION = 0x7fffffff;
const RGBA_CHANNELS = 4;
const STORED_BLOCK_BYTES = 0xffff;

const CRC_TABLE = buildCrcTable();

export async function exportPNG(
  source: PngCaptureSource,
  width: number,
  height: number,
): Promise<Blob> {
  assertDimension(width, 'width');
  assertDimension(height, 'height');
  const expected = width * height * RGBA_CHANNELS;
  if (!Number.isSafeInteger(expected)) {
    throw new ExportError('EXP-E002', `Image size ${width}x${height} is too large`);
  }

  let pixels: Uint8Array;
  try {
    pixels = await source.capturePixels(width, height);
  } catch (error) {
    throw new ExportError(
      'EXP-E004',
      `Capture failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!(pixels instanceof Uint8Array) || pixels.length !== expected) {
    throw new ExportError(
      'EXP-E004',
      `Capture returned ${pixels instanceof Uint8Array ? pixels.length : 0} bytes; expected ${expected}`,
    );
  }

  try {
    return await encodePng(pixels, width, height);
  } catch (error) {
    if (error instanceof ExportError) throw error;
    throw new ExportError(
      'EXP-E004',
      `PNG encoding failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function assertDimension(value: number, name: string): void {
  if (!Number.isInteger(value) || !Number.isFinite(value) || value <= 0 || value > MAX_DIMENSION) {
    throw new ExportError('EXP-E002', `Invalid ${name}: ${value}`);
  }
}

async function encodePng(pixels: Uint8Array, width: number, height: number): Promise<Blob> {
  const offscreen = await encodeWithOffscreenCanvas(pixels, width, height);
  if (offscreen !== null) return offscreen;

  const canvas = await encodeWithDomCanvas(pixels, width, height);
  if (canvas !== null) return canvas;

  const bytes = encodePngBytes(pixels, width, height);
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'image/png' });
}

async function encodeWithOffscreenCanvas(
  pixels: Uint8Array,
  width: number,
  height: number,
): Promise<Blob | null> {
  if (typeof OffscreenCanvas === 'undefined' || typeof ImageData === 'undefined') return null;
  try {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (context === null) return null;
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    return blob.type === 'image/png' ? blob : new Blob([blob], { type: 'image/png' });
  } catch {
    return null;
  }
}

async function encodeWithDomCanvas(
  pixels: Uint8Array,
  width: number,
  height: number,
): Promise<Blob | null> {
  if (typeof document === 'undefined' || typeof ImageData === 'undefined') return null;
  if (typeof document.createElement !== 'function') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (context === null) return null;
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((value) => resolve(value), 'image/png');
    });
    return blob;
  } catch {
    return null;
  }
}

function encodePngBytes(pixels: Uint8Array, width: number, height: number): Uint8Array {
  const stride = width * RGBA_CHANNELS;
  const raw = new Uint8Array(height * (stride + 1));
  for (let row = 0; row < height; row++) {
    const source = row * stride;
    const target = row * (stride + 1);
    raw[target] = 0;
    raw.set(pixels.subarray(source, source + stride), target + 1);
  }

  const ihdr = new Uint8Array(13);
  const header = new DataView(ihdr.buffer);
  header.setUint32(0, width, false);
  header.setUint32(4, height, false);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const parts = [
    PNG_SIGNATURE,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlibStore(raw)),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  return concat(parts);
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false);
  return out;
}

function zlibStore(raw: Uint8Array): Uint8Array {
  const blockCount = Math.max(1, Math.ceil(raw.length / STORED_BLOCK_BYTES));
  const out = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
  out[0] = 0x78;
  out[1] = 0x01;

  let offset = 2;
  let position = 0;
  for (let block = 0; block < blockCount; block++) {
    const length = Math.min(STORED_BLOCK_BYTES, raw.length - position);
    const final = block === blockCount - 1 ? 1 : 0;
    const complement = ~length & 0xffff;
    out[offset++] = final;
    out[offset++] = length & 0xff;
    out[offset++] = (length >>> 8) & 0xff;
    out[offset++] = complement & 0xff;
    out[offset++] = (complement >>> 8) & 0xff;
    out.set(raw.subarray(position, position + length), offset);
    offset += length;
    position += length;
  }

  const adler = adler32(raw);
  out[offset++] = (adler >>> 24) & 0xff;
  out[offset++] = (adler >>> 16) & 0xff;
  out[offset++] = (adler >>> 8) & 0xff;
  out[offset++] = adler & 0xff;
  return out;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (const byte of bytes) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    const table = CRC_TABLE[(crc ^ byte) & 0xff] ?? 0;
    crc = table ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildCrcTable(): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  let length = 0;
  for (const part of parts) length += part.length;
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
