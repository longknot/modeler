import { describe, expect, it } from 'vitest';

import { firstRule, parseOk } from '../../helpers.js';

describe('rules', () => {
  it('[LANG-R016] preserves duplicate rule names as one ordered group', () => {
    const ast = parseOk('rule TREE 2 { VERTEX } rule OTHER { } rule TREE 0 { LINETO }');
    const rules = ast.statements.filter((statement) => statement.kind === 'rule');
    expect(rules.map((statement) => (statement.kind === 'rule' ? statement.name : ''))).toEqual([
      'TREE',
      'OTHER',
      'TREE',
    ]);
    expect(rules[0]).toMatchObject({ kind: 'rule', name: 'TREE', weight: 2 });
    expect(rules[2]).toMatchObject({ kind: 'rule', name: 'TREE', weight: 0 });
  });

  it('[LANG-R003] parses weights, defaults, and nested shapes', () => {
    const ast = parseOk('rule R 0.5 { FRAME { x 1 } VERTEX } rule S { }');
    const rule = firstRule(ast);
    expect(rule.name).toBe('R');
    expect(rule.weight).toBe(0.5);
    expect(rule.body.items).toHaveLength(2);

    const frame = rule.body.items[0];
    expect(frame?.kind).toBe('command');
    if (frame?.kind === 'command') {
      expect(frame.name).toBe('FRAME');
      expect(frame.body?.items[0]?.kind).toBe('transform');
    }

    const second = ast.statements[1];
    expect(second?.kind).toBe('rule');
    if (second?.kind === 'rule') expect(second.weight).toBe(1);
  });
});
