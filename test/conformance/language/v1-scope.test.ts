import { describe, expect, it } from 'vitest';

import { firstRule, parseFail, parseOk } from '../../helpers.js';

describe('v1 scope', () => {
  it('[LANG-R009] rejects unknown directives, and strategies', () => {
    expect(parseFail('maxdepth 10').code).toBe('LANG-E009');
    expect(parseFail('selector R scale').code).toBe('LANG-E009');
    expect(parseFail('isosurface S { w 1 }').code).toBe('LANG-E009');
  });

  it('[LANG-R009] treats unknown shape identifiers as rule references', () => {
    const rule = firstRule(parseOk('rule R { WAT{} }'));
    expect(rule.body.items[0]).toMatchObject({ kind: 'command', name: 'WAT' });
  });
});
