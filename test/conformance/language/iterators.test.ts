import { describe, expect, it } from 'vitest';

import { firstRule, parseOk } from '../../helpers.js';

describe('rule iterator clauses', () => {
  it('[LANG-R019] parses attach and iterate clauses in source order', () => {
    const rule = firstRule(
      parseOk('rule spiralring2 * ringpath : firstspiral : secondspiral { SLINETO }'),
    );

    expect(rule.iterators).toEqual([
      expect.objectContaining({ name: 'ringpath', mode: 'iterate' }),
      expect.objectContaining({ name: 'firstspiral', mode: 'attach' }),
      expect.objectContaining({ name: 'secondspiral', mode: 'attach' }),
    ]);
  });

  it('[LANG-R019] accepts clauses before a weight and fps', () => {
    const rule = firstRule(parseOk('rule earth : orbit : spin 0.5 fps 30 { VERTEX }'));

    expect(rule.iterators.map((entry) => entry.name)).toEqual(['orbit', 'spin']);
    expect(rule.weight).toBe(0.5);
    expect(rule.fps).toBe(30);
  });
});
