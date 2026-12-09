import { describe, expect, it } from 'vitest';

import { streamOk } from './helpers.js';

describe('evaluated light output', () => {
  it('[LIGHT-R010] exposes lights alongside commands', () => {
    const stream = streamOk(`
      lightrule L
      startshape S
      rule S { VERTEX }
      rule L { LIGHT { x 2 R 0.5 G 0.75 B 1 } }
    `);

    expect(stream.commands).toHaveLength(1);
    expect(stream.lights).toEqual([{ position: [2, 0, 0], color: [0.5, 0.75, 1], radius: 1 }]);
  });
});
