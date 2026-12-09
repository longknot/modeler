import { describe, expect, it } from 'vitest';

import { geometry } from './linerule-helpers.js';

describe('line profile attributes', () => {
  it('[GEO-R019] adds profile color and weight to the endpoint context', () => {
    const buffers = geometry(`
      startshape START
      linerule PROFILE
      rule START { R 0.25 G 0.1 u 0.2 v 0.4 MOVETO { z -1 } LINETO { z 1 } }
      rule PROFILE {
        VERTEX { x 1 R 0.5 G 0.2 u 0.75 v 0.1 }
        VERTEX { x -1 }
      }
    `);
    expect(buffers.colors[0]).toBeCloseTo(0.75);
    expect(buffers.colors[1]).toBeCloseTo(0.3);
    expect(buffers.weights[0]).toBeCloseTo(0.95);
    expect(buffers.weights[1]).toBeCloseTo(0.5);
  });
});
