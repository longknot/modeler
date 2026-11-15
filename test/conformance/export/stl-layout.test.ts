import { describe, expect, it } from 'vitest';

import { exportSTL } from '../../../src/export/index.js';
import { geometry, parseStl } from './helpers.js';

const HEADER_TEXT = 'Exported from modeler.js [https://www.github.com/meanderix/modeler]';

describe('binary STL layout', () => {
  it('[EXP-R001] writes the 80-byte header, little-endian count, and 50-byte facets', () => {
    const bytes = exportSTL(
      geometry([
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
      ]),
    );

    expect(bytes.length).toBe(84 + 50);
    const parsed = parseStl(bytes);
    expect(parsed.header).toBe(HEADER_TEXT);
    expect(parsed.count).toBe(1);
    expect(parsed.facets).toHaveLength(1);

    const facet = parsed.facets[0];
    expect(facet?.attribute).toBe(0);
    expect(facet?.vertices).toEqual([
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ]);

    for (let i = HEADER_TEXT.length; i < 80; i++) {
      expect(bytes[i]).toBe(0);
    }
  });

  it('[EXP-R001] encodes the triangle count little-endian', () => {
    const bytes = exportSTL(
      geometry([
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ]),
    );

    expect(bytes.length).toBe(84 + 50 * 2);
    expect(Array.from(bytes.subarray(80, 84))).toEqual([2, 0, 0, 0]);
    expect(parseStl(bytes).count).toBe(2);
  });

  it('[EXP-R001] writes float32 vertices little-endian', () => {
    const bytes = exportSTL(
      geometry([
        [1, 2, 3],
        [1, 0, 0],
        [0, 1, 0],
      ]),
    );

    expect(Array.from(bytes.subarray(96, 100))).toEqual([0x00, 0x00, 0x80, 0x3f]);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getFloat32(96, true)).toBe(1);
    expect(view.getFloat32(100, true)).toBe(2);
    expect(view.getFloat32(104, true)).toBe(3);
  });
});
