import { describe, expect, it } from 'vitest';

import { evaluateExpression } from '../../../src/language/index.js';
import { evaluate, exprOk } from '../../helpers.js';

describe('evaluation', () => {
  it('[EXPR-R005] is pure and deterministic', () => {
    const ast = exprOk('x*x + y');
    const env = { x: 2, y: 1, z: 0 };

    expect(evaluateExpression(ast, env)).toBe(5);
    expect(evaluateExpression(ast, env)).toBe(5);
    expect(evaluate('1 / 0')).toBe(Number.POSITIVE_INFINITY);
  });

  it('[EXPR-R005] evaluates long flat binary chains without overflow', () => {
    const source = `1${'+1'.repeat(20000)}`;
    expect(evaluate(source)).toBe(20001);
  });
});
