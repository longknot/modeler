import { describe, expect, it } from 'vitest';

import { firstRule, parseFail, parseOk } from '../../helpers.js';

describe('isosurface invocation grammar', () => {
  it('[LANG-R009] accepts a declared isosurface name as a command', () => {
    const ast = parseOk('isosurface blob { function { x } }\nstartshape S\nrule S { blob }');
    const rule = firstRule(ast);
    expect(rule.body.items[0]).toMatchObject({ kind: 'command', name: 'blob' });
  });

  it('[LANG-R009] rejects an undeclared non-drawable command', () => {
    expect(parseFail('rule S { blob }').code).toBe('LANG-E009');
  });

  it('[LANG-R009][LANG-R011] a declared isosurface shadows a same-named built-in command', () => {
    const ast = parseOk(
      'isosurface vertex { function { x } }\nstartshape S\nrule S { vertex VERTEX }',
    );
    const rule = firstRule(ast);
    expect(rule.body.items[0]).toMatchObject({ kind: 'command', name: 'vertex' });
    expect(rule.body.items[1]).toMatchObject({ kind: 'command', name: 'VERTEX' });
  });

  it('[LANG-R009] rejects use before the isosurface declaration', () => {
    const source = 'startshape S\nrule S { blob }\nisosurface blob { function { x } }';
    expect(parseFail(source).code).toBe('LANG-E009');
  });
});
