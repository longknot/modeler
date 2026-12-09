import { describe, expect, it } from 'vitest';

import { streamOk } from './helpers.js';

describe('light frames and colors', () => {
  it('[LIGHT-R003] uses the transformed frame position and RGB color', () => {
    const stream = streamOk(`
      lightrule L
      startshape S
      rule S { }
      rule L { FRAME { x 2 } LIGHT { y 3 R 1 G 0.5 B 0.25 A 0.4 } }
    `);

    expect(stream.lights).toEqual([{ position: [2, 3, 0], color: [1, 0.5, 0.25], radius: 1 }]);
  });

  it('[LIGHT-R003] evaluates the light body on a copy of the current frame', () => {
    const stream = streamOk(`
      lightrule L
      startshape S
      rule S { }
      rule L { LIGHT { x 5 } LIGHT {} }
    `);

    expect(stream.lights).toEqual([
      { position: [5, 0, 0], color: [0, 0, 0], radius: 1 },
      { position: [0, 0, 0], color: [0, 0, 0], radius: 1 },
    ]);
  });
});
