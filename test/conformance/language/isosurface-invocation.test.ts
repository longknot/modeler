import { describe, expect, it } from 'vitest';

import { firstRule, parseOk } from '../../helpers.js';

describe('isosurface invocation grammar', () => {
  it('[LANG-R009] accepts a declared isosurface name as a command', () => {
    const ast = parseOk('isosurface blob { function { x } }\nstartshape S\nrule S { blob }');
    const rule = firstRule(ast);
    expect(rule.body.items[0]).toMatchObject({ kind: 'command', name: 'blob' });
  });

  it('[LANG-R009][LANG-R015] parses an undeclared non-drawable as a rule reference', () => {
    const rule = firstRule(parseOk('rule S { blob }'));
    expect(rule.body.items[0]).toMatchObject({ kind: 'command', name: 'blob' });
  });

  it('[LANG-R009][LANG-R011] a declared isosurface shadows a same-named built-in command', () => {
    const ast = parseOk(
      'isosurface vertex { function { x } }\nstartshape S\nrule S { vertex VERTEX }',
    );
    const rule = firstRule(ast);
    expect(rule.body.items[0]).toMatchObject({ kind: 'command', name: 'vertex' });
    expect(rule.body.items[1]).toMatchObject({ kind: 'command', name: 'VERTEX' });
  });

  it('[LANG-R009][LANG-R015] parses use before the isosurface declaration as a reference', () => {
    const source = 'startshape S\nrule S { blob }\nisosurface blob { function { x } }';
    const rule = firstRule(parseOk(source));
    expect(rule.body.items[0]).toMatchObject({ kind: 'command', name: 'blob' });
  });
});
