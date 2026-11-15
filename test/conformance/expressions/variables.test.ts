import { describe, expect, it } from 'vitest';

import { evaluate, exprFail } from '../../helpers.js';

describe('variables', () => {
  it('[EXPR-R003] supports x, y, z and rejects other identifiers', () => {
    expect(evaluate('x + y * z', { x: 1, y: 2, z: 3 })).toBe(7);
    expect(exprFail('w').code).toBe('EXPR-E002');
  });

  it('[EXPR-R003] rejects constants and the deferred time variable', () => {
    expect(exprFail('pi').code).toBe('EXPR-E002');
    expect(exprFail('e').code).toBe('EXPR-E002');
    expect(exprFail('t').code).toBe('EXPR-E002');
  });
});
