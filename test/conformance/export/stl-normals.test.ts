import { describe, expect, it } from 'vitest';

import { exportSTL } from '../../../src/export/index.js';
import { geometry, parseStl } from './helpers.js';

describe('STL facet normals', () => {
  it('[EXP-R002] derives the normal from counter-clockwise winding', () => {
    const parsed = parseStl(
      exportSTL(
        geometry([
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
        ]),
      ),
    );
    expect(parsed.facets[0]?.normal).toEqual([0, 0, 1]);
  });

  it('[EXP-R002] reverses the normal for clockwise winding', () => {
    const parsed = parseStl(
      exportSTL(
        geometry([
          [0, 0, 0],
          [0, 1, 0],
          [1, 0, 0],
        ]),
      ),
    );
    expect(parsed.facets[0]?.normal).toEqual([0, 0, -1]);
  });

  it('[EXP-R002] normalizes arbitrary facet normals', () => {
    const parsed = parseStl(
      exportSTL(
        geometry([
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ]),
      ),
    );
    const normal = parsed.facets[0]?.normal;
    const unit = 1 / Math.sqrt(3);
    expect(normal?.[0]).toBeCloseTo(unit, 6);
    expect(normal?.[1]).toBeCloseTo(unit, 6);
    expect(normal?.[2]).toBeCloseTo(unit, 6);
    expect(Math.hypot(...(normal ?? [0, 0, 0]))).toBeCloseTo(1, 6);
  });

  it('[EXP-R002] is deterministic across repeated exports', () => {
    const buffers = geometry([
      [0.1, 0.2, 0.3],
      [1.5, -2.5, 0.25],
      [-0.75, 0.5, 3.25],
    ]);
    const first = exportSTL(buffers);
    const second = exportSTL(buffers);
    expect(Array.from(first)).toEqual(Array.from(second));
  });

  it('[EXP-R002] emits a zero normal for a degenerate triangle', () => {
    const parsed = parseStl(
      exportSTL(
        geometry([
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
        ]),
      ),
    );
    expect(parsed.count).toBe(1);
    expect(parsed.facets[0]?.normal).toEqual([0, 0, 0]);
  });
});
