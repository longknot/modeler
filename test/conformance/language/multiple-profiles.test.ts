import { describe, expect, it } from 'vitest';

import { firstRule, parseFail, parseOk } from '../../helpers.js';

describe('multiple line profile syntax', () => {
  it('[LANG-R022] parses LINETO and ALINETO profile selectors', () => {
    const rule = firstRule(
      parseOk(`
        startshape START
        rule START {
          LINETO(ROUND) { x 1 }
          alineto(round) { y 1 }
        }
      `),
    );
    expect(rule.body.items[0]).toMatchObject({
      kind: 'command',
      name: 'LINETO',
      profile: 'ROUND',
    });
    expect(rule.body.items[1]).toMatchObject({
      kind: 'command',
      name: 'ALINETO',
      profile: 'round',
    });
  });

  it('[LANG-R022] rejects empty, unterminated, and misplaced selectors', () => {
    expect(parseFail('rule START { LINETO() { x 1 } }').code).toBe('LANG-E014');
    expect(parseFail('rule START { LINETO(ROUND { x 1 } }').code).toBe('LANG-E014');
    expect(parseFail('rule START { SLINETO(ROUND) { x 1 } }').code).toBe('LANG-E009');
    expect(parseFail('rule START { RULE(ROUND) { x 1 } }').code).toBe('LANG-E009');
  });

  it('[LANG-R022] rejects a selector when an isosurface shadows the command', () => {
    expect(
      parseFail(`
        isosurface LINETO { xyz -1 1 4 function { 0 } }
        rule START { LINETO(ROUND) { x 1 } }
      `).code,
    ).toBe('LANG-E009');
  });
});
