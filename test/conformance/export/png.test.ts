import { inflateSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import { exportPNG } from '../../../src/export/index.js';
import { imageData, parsePng } from './helpers.js';

async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

function inflate(parsed: ReturnType<typeof parsePng>): Uint8Array {
  const parts = parsed.chunks
    .filter((chunk) => chunk.type === 'IDAT')
    .map((chunk) => Buffer.from(chunk.data));
  return new Uint8Array(inflateSync(Buffer.concat(parts)));
}

describe('PNG export', () => {
  it('[EXP-R003] produces a valid PNG with the requested dimensions', async () => {
    const requests: Array<readonly [number, number]> = [];
    const source = {
      capturePixels: async (width: number, height: number): Promise<Uint8Array> => {
        requests.push([width, height]);
        return imageData(width, height);
      },
    };

    const blob = await exportPNG(source, 640, 480);
    expect(requests).toEqual([[640, 480]]);
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBeGreaterThan(0);

    const parsed = parsePng(await bytesOf(blob));
    expect(parsed.signature).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(parsed.width).toBe(640);
    expect(parsed.height).toBe(480);
    expect(parsed.bitDepth).toBe(8);
    expect(parsed.colorType).toBe(6);
    expect(parsed.compression).toBe(0);
    expect(parsed.filter).toBe(0);
    expect(parsed.interlace).toBe(0);
    expect(parsed.chunks.map((chunk) => chunk.type)).toEqual(['IHDR', 'IDAT', 'IEND']);
  });

  it('[EXP-R003] encodes top-down RGBA rows without flipping', async () => {
    const width = 4;
    const height = 3;
    const pixels = imageData(width, height);
    pixels.set([10, 20, 30, 255], 0);
    const source = { capturePixels: async (): Promise<Uint8Array> => pixels };

    const parsed = parsePng(await bytesOf(await exportPNG(source, width, height)));
    const raw = inflate(parsed);
    const stride = width * 4;

    for (let row = 0; row < height; row++) {
      const start = row * (stride + 1);
      expect(raw[start]).toBe(0);
      expect(Array.from(raw.subarray(start + 1, start + 1 + stride))).toEqual(
        Array.from(pixels.subarray(row * stride, (row + 1) * stride)),
      );
    }
  });
});
