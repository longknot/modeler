import { describe, expect, it } from 'vitest';

import { lowerFail } from '../params/helpers.js';

describe('module cycles', () => {
  it('[MOD-R002] rejects self-imports', () => {
    const result = lowerFail('import "a"', {
      resolver: { resolve: () => 'import "a"' },
    });
    expect(result.code).toBe('MOD-E002');
  });

  it('[MOD-R002] rejects two-node and deeper cycles', () => {
    const two = lowerFail('import "a"', {
      resolver: {
        resolve: (spec) => (spec === 'a' ? 'import "b"' : 'import "a"'),
      },
    });
    expect(two.code).toBe('MOD-E002');

    const three = lowerFail('import "a"', {
      resolver: {
        resolve: (spec) => ({ a: 'import "b"', b: 'import "c"', c: 'import "a"' })[spec],
      },
    });
    expect(three.code).toBe('MOD-E002');
  });
});
