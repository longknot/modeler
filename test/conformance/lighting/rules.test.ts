import { describe, expect, it } from 'vitest';

import { streamOk } from './helpers.js';

describe('light rule evaluation', () => {
  it('[LIGHT-R004] supports nested rules and selectors', () => {
    const stream = streamOk(`
      lightrule L
      selector L sequential
      startshape S
      rule S { }
      rule L { INNER { R 1 } }
      rule L { INNER { R 0.5 } }
      rule INNER { LIGHT { x 1 } }
    `);

    expect(stream.lights).toEqual([{ position: [1, 0, 0], color: [1, 0, 0], radius: 1 }]);
  });

  it('[LIGHT-R004] supports multi-level rule nesting', () => {
    const stream = streamOk(`
      lightrule L
      startshape S
      rule S { }
      rule L { OUTER { x 1 } }
      rule OUTER { INNER { y 2 } }
      rule INNER { LIGHT { z 3 } }
    `);
    expect(stream.lights).toEqual([{ position: [1, 2, 3], color: [0, 0, 0], radius: 1 }]);
  });
});
