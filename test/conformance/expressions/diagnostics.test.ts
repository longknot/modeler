import { describe, expect, it } from 'vitest';

import { parseExpression } from '../../../src/language/index.js';
import { exprFail } from '../../helpers.js';

describe('expression diagnostics', () => {
  it('[EXPR-R006] returns coded diagnostics with spans and never throws', () => {
    expect(exprFail('').code).toBe('EXPR-E006');
    expect(exprFail('1 2').code).toBe('EXPR-E005');
    expect(exprFail('1 +').code).toBe('EXPR-E001');
    expect(exprFail('foo').code).toBe('EXPR-E002');

    const diagnostic = exprFail('foo');
    expect(diagnostic.span.line).toBe(1);
    expect(() => parseExpression('1 +')).not.toThrow();
  });

  it('[EXPR-R006] caps nesting instead of overflowing the stack', () => {
    const deep = `${'('.repeat(5000)}1${')'.repeat(5000)}`;
    expect(exprFail(deep).code).toBe('EXPR-E007');
    expect(() => parseExpression(deep)).not.toThrow();
  });

  it('[EXPR-R006] caps call nesting with EXPR-E007', () => {
    const deep = `${'sin('.repeat(5000)}1${')'.repeat(5000)}`;
    expect(exprFail(deep).code).toBe('EXPR-E007');
    expect(() => parseExpression(deep)).not.toThrow();
  });

  it('[EXPR-R006] caps unary and power nesting at 256', () => {
    expect(parseExpression(`${'-'.repeat(256)}1`).ok).toBe(true);
    expect(exprFail(`${'-'.repeat(257)}1`).code).toBe('EXPR-E007');
    expect(parseExpression(`${'2^'.repeat(256)}2`).ok).toBe(true);
    expect(exprFail(`${'2^'.repeat(257)}2`).code).toBe('EXPR-E007');
  });

  it('[EXPR-R006] maps invalid numeric literals to EXPR-E004', () => {
    expect(exprFail('1e').code).toBe('EXPR-E004');
    expect(exprFail('1.2.3').code).toBe('EXPR-E004');
  });

  it('[EXPR-R006] enforces the 256/257 boundary for parentheses and calls', () => {
    const parens = (n: number): string => `${'('.repeat(n)}1${')'.repeat(n)}`;
    expect(parseExpression(parens(256)).ok).toBe(true);
    expect(exprFail(parens(257)).code).toBe('EXPR-E007');

    const calls = (n: number): string => `${'sin('.repeat(n)}1${')'.repeat(n)}`;
    expect(parseExpression(calls(256)).ok).toBe(true);
    expect(exprFail(calls(257)).code).toBe('EXPR-E007');
  });
});
