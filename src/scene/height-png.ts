import type { HeightMap } from '../geometry/height-map.js';
import { PNG_SIGNATURE, crc32 } from '../png.js';

// Keep numerical samples out of the browser's image color management pipeline.
export async function decodeHeightPNG(bytes: Uint8Array, remaining: number): Promise<HeightMap> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (!PNG_SIGNATURE.every((byte, i) => bytes[i] === byte))
    throw Error('Expected a PNG height map');
  let width = 0;
  let height = 0;
  let channels = 0;
  let state: 'header' | 'before' | 'data' | 'after' | 'done' = 'header';
  const compressed = new Uint8Array(bytes.length);
  let length = 0;
  for (let offset = 8; offset < bytes.length; ) {
    if (offset + 12 > bytes.length) throw Error('Truncated height PNG');
    const size = view.getUint32(offset);
    const start = offset + 8;
    const end = start + size;
    if (end + 4 > bytes.length || crc32(bytes.subarray(offset + 4, end)) !== view.getUint32(end))
      throw Error('Invalid PNG chunk length or checksum');
    const tag = String.fromCharCode(...bytes.subarray(offset + 4, start));
    if (!/^[a-zA-Z]{2}[A-Z][a-zA-Z]$/.test(tag)) throw Error('Invalid PNG chunk type');
    offset = end + 4;
    if (state === 'header') {
      if (tag !== 'IHDR' || size !== 13) throw Error('Missing PNG header');
      width = view.getUint32(start);
      height = view.getUint32(start + 4);
      if (width < 2 || height < 2 || width * height > remaining)
        throw Error('Invalid or excessive height map dimensions');
      const color = bytes[start + 9];
      channels = color === 0 ? 1 : color === 2 ? 3 : color === 4 ? 2 : color === 6 ? 4 : 0;
      if (
        !channels ||
        bytes[start + 8] !== 8 ||
        bytes[start + 10] ||
        bytes[start + 11] ||
        bytes[start + 12]
      )
        throw Error('Expected noninterlaced 8-bit grayscale PNG');
      state = 'before';
    } else if (tag === 'IDAT') {
      if (state === 'after') throw Error('Nonconsecutive PNG data');
      compressed.set(bytes.subarray(start, end), length);
      length += size;
      state = 'data';
    } else if (tag === 'IEND') {
      if (size || offset !== bytes.length || !length) throw Error('Invalid end of PNG');
      state = 'done';
    } else {
      if (/^[A-Z]/.test(tag) || ['tRNS', 'acTL', 'fcTL', 'fdAT'].includes(tag))
        throw Error(`Unsupported height PNG chunk ${tag}`);
      if (state === 'data') state = 'after';
    }
  }
  if (state !== 'done') throw Error('Incomplete height PNG');
  const stride = 1 + width * channels;
  const rows = await inflate(compressed.subarray(0, length), height * stride);
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const line = y * stride;
    const filter = rows[line] as number;
    if (filter > 4) throw Error('Invalid PNG scanline filter');
    for (let i = line + 1; i < line + stride; i++) {
      const left = i > line + channels;
      const a = left ? (rows[i - channels] as number) : 0;
      const b = y ? (rows[i - stride] as number) : 0;
      const c = y && left ? (rows[i - stride - channels] as number) : 0;
      const pred =
        filter === 0
          ? 0
          : filter === 1
            ? a
            : filter === 2
              ? b
              : filter === 3
                ? (a + b) >>> 1
                : paeth(a, b, c);
      rows[i] = (rows[i] as number) + pred;
    }
    for (let x = 0; x < width; x++) {
      const i = line + 1 + x * channels;
      const v = rows[i] as number;
      if (
        (channels >= 3 && (rows[i + 1] !== v || rows[i + 2] !== v)) ||
        (channels % 2 === 0 && rows[i + channels - 1] !== 255)
      )
        throw Error('Height maps require opaque grayscale pixels');
      data[y * width + x] = v;
    }
  }
  return { width, height, data };
}

function paeth(left: number, above: number, corner: number) {
  const a = Math.abs(above - corner);
  const b = Math.abs(left - corner);
  const c = Math.abs(left + above - 2 * corner);
  return a <= b && a <= c ? left : b <= c ? above : corner;
}

// Stop on the first excess chunk rather than buffering an unbounded inflate.
async function inflate(bytes: Uint8Array<ArrayBuffer>, expected: number) {
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('deflate'))
    .getReader();
  const rows = new Uint8Array(expected);
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > expected) {
        await reader.cancel();
        throw Error('PNG data exceeds declared dimensions');
      }
      rows.set(value, offset);
      offset += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  if (offset !== expected) throw Error('Incomplete PNG scanlines');
  return rows;
}
