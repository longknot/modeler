import { describe, expect, it } from 'vitest';

import { errorCode, streamOk } from './helpers.js';

describe('light limits', () => {
  it('[LIGHT-R006] accepts four lights and rejects more', () => {
    const four = streamOk(`
      lightrule L
      startshape S
      rule S { }
      rule L { LIGHT{x 1} LIGHT{x 2} LIGHT{x 3} LIGHT{x 4} }
    `);
    expect(four.lights).toHaveLength(4);

    expect(
      errorCode(`
        lightrule L
        startshape S
        rule S { }
        rule L { LIGHT{x 1} LIGHT{x 2} LIGHT{x 3} LIGHT{x 4} LIGHT{x 5} }
      `),
    ).toBe('EVAL-E010');
  });
});
