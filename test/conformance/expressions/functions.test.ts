import { describe, expect, it } from 'vitest';

import { evaluate, exprFail } from '../../helpers.js';

const UNARY: readonly (readonly [string, (x: number) => number])[] = [
  ['sin', Math.sin],
  ['cos', Math.cos],
  ['tan', Math.tan],
  ['asin', Math.asin],
  ['acos', Math.acos],
  ['atan', Math.atan],
  ['exp', Math.exp],
  ['log', Math.log],
  ['sqrt', Math.sqrt],
  ['abs', Math.abs],
  ['floor', Math.floor],
  ['ceil', Math.ceil],
];

const BINARY: readonly (readonly [string, (a: number, b: number) => number])[] = [
  ['atan2', Math.atan2],
  ['pow', Math.pow],
  ['min', Math.min],
  ['max', Math.max],
];

describe('functions', () => {
  it('[EXPR-R004] supports the full whitelist', () => {
    for (const [name, fn] of UNARY) {
      expect(evaluate(`${name}(0.5)`)).toBeCloseTo(fn(0.5));
    }
    for (const [name, fn] of BINARY) {
      expect(evaluate(`${name}(2, 3)`)).toBeCloseTo(fn(2, 3));
    }
  });

  it('[EXPR-R004] enforces fixed arity and rejects unknown functions', () => {
    expect(exprFail('foo(x)').code).toBe('EXPR-E002');

    for (const [name] of UNARY) {
      expect(exprFail(`${name}()`).code).toBe('EXPR-E003');
      expect(exprFail(`${name}(1, 2)`).code).toBe('EXPR-E003');
    }
    for (const [name] of BINARY) {
      expect(exprFail(`${name}(1)`).code).toBe('EXPR-E003');
      expect(exprFail(`${name}(1, 2, 3)`).code).toBe('EXPR-E003');
    }
  });
});
