import { describe, expect, it } from 'vitest';

import { firstRule, parseOk } from '../../helpers.js';

describe('rules', () => {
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
