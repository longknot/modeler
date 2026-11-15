import { describe, expect, it } from 'vitest';

import { evaluate } from '../../helpers.js';

describe('operators', () => {
  it('[EXPR-R002] implements precedence and associativity', () => {
    expect(evaluate('1 + 2 * 3')).toBe(7);
    expect(evaluate('2 ^ 3 ^ 2')).toBe(512);
    expect(evaluate('-2 ^ 2')).toBe(-4);
    expect(evaluate('(-2) ^ 2')).toBe(4);
    expect(evaluate('7 % 4')).toBe(3);
    expect(evaluate('1 - 2 - 3')).toBe(-4);
    expect(evaluate('+2 ^ 2')).toBe(4);
    expect(evaluate('2 ^ -3')).toBeCloseTo(0.125);
  });
});
