import { describe, expect, it } from 'vitest';

import { exportSTL } from '../../../src/export/index.js';
import { geometry, parseStl } from './helpers.js';

describe('empty STL export', () => {
  it('[EXP-R005] emits a valid zero-triangle STL', () => {
    const bytes = exportSTL(geometry([]));

    expect(bytes.length).toBe(84);
    const parsed = parseStl(bytes);
    expect(parsed.count).toBe(0);
    expect(parsed.facets).toHaveLength(0);
    expect(Array.from(bytes.subarray(80, 84))).toEqual([0, 0, 0, 0]);
  });
});
