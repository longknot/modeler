import { describe, expect, it } from 'vitest';

import { firstRule, parseFail, parseOk } from '../../helpers.js';

describe('case sensitivity', () => {
  it('[LANG-R011] applies the documented case rules', () => {
    const ast = parseOk('rule R { Vertex R 0.5 }');
    const rule = firstRule(ast);
    expect(rule.body.items[0]).toMatchObject({ kind: 'command', name: 'VERTEX' });
    expect(rule.body.items[1]).toMatchObject({ kind: 'transform', key: 'R', value: 0.5 });

    expect(parseFail('startshape R\nStartshape S').code).toBe('LANG-E009');
    expect(parseFail('rule R { r 90 }').code).toBe('LANG-E009');
    expect(parseFail('evalmode BFS').code).toBe('LANG-E013');
    expect(parseFail('selector S HASH').code).toBe('LANG-E009');

    const units = firstRule(parseOk('rule R { rz 1 DEGREES }'));
    expect(units.body.items[0]).toMatchObject({ kind: 'transform', key: 'rz', unit: null });
    expect(units.body.items[1]).toMatchObject({ kind: 'command', name: 'DEGREES' });
  });

  it('[LANG-R011] treats identifiers case-sensitively', () => {
    const ast = parseOk('rule R { VERTEX } rule r { VERTEX }');
    const names = ast.statements
      .filter((statement) => statement.kind === 'rule')
      .map((statement) => (statement.kind === 'rule' ? statement.name : ''));
    expect(names).toEqual(['R', 'r']);
  });
});
