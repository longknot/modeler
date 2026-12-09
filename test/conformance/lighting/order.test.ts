import { describe, expect, it } from 'vitest';

import { streamOk } from './helpers.js';

describe('light ordering', () => {
  it('[LIGHT-R007] follows emission order', () => {
    const stream = streamOk(`
      lightrule L
      startshape S
      rule S { }
      rule L {
        LIGHT { x 1 R 1 }
        INNER{}
        LIGHT { x 3 B 1 }
      }
      rule INNER { LIGHT { x 2 G 1 } }
    `);

    expect(stream.lights).toEqual([
      { position: [1, 0, 0], color: [1, 0, 0], radius: 1 },
      { position: [2, 0, 0], color: [0, 1, 0], radius: 1 },
      { position: [3, 0, 0], color: [0, 0, 1], radius: 1 },
    ]);
  });
});
