import { describe, expect, it } from 'vitest';

import { parseFail, parseOk } from '../../helpers.js';

describe('expression bodies', () => {
  it('[LANG-R005] parses isosurface function bodies into an expression AST', () => {
    const ast = parseOk('isosurface S { function { x*x + y } }');
    const iso = ast.statements[0];
    if (iso === undefined || iso.kind !== 'isosurface') {
      throw new Error('expected an isosurface');
    }

    const fn = iso.properties.find((property) => property.kind === 'function');
    expect(fn?.kind).toBe('function');
    if (fn?.kind === 'function') expect(fn.expression.kind).toBe('binary');
  });

  it('[LANG-R005] delegates expression-body strings to EXPR-E001', () => {
    expect(parseFail('isosurface S { function { "x" } }').code).toBe('EXPR-E001');
  });
});
