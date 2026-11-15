import { describe, expect, it } from 'vitest';

import { exprOk } from '../../helpers.js';

describe('expression lexing', () => {
  it('[EXPR-R001] parses integer, decimal, leading-dot, and exponent literals', () => {
    const cases: readonly (readonly [string, number])[] = [
      ['1', 1],
      ['1.5', 1.5],
      ['.5', 0.5],
      ['1e-3', 0.001],
      ['2E3', 2000],
    ];

    for (const [source, value] of cases) {
      const ast = exprOk(source);
      expect(ast.kind).toBe('number');
      if (ast.kind === 'number') expect(ast.value).toBeCloseTo(value);
    }
  });
});
