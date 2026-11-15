import { describe, expect, it } from 'vitest';

import { lex, parseExpression } from '../../../src/language/index.js';
import { exprOk } from '../../helpers.js';

describe('shared token stream', () => {
  it('[EXPR-R007] preserves source spans from the shared lexer', () => {
    const ast = exprOk('x + 1');
    expect(ast.span.start).toBe(0);
    expect(ast.span.end).toBe(5);

    const { tokens } = lex('  x  ');
    const first = tokens[0];
    if (first === undefined) throw new Error('missing token');
    expect(first.span.column).toBe(3);

    const empty = parseExpression('// note\n');
    expect(empty.ok).toBe(false);
  });
});
