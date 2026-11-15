import { describe, expect, it } from 'vitest';

import { parse } from '../../../src/language/index.js';
import { parseFail, parseOk } from '../../helpers.js';

describe('diagnostics', () => {
  it('[LANG-R008] returns diagnostics as values', () => {
    const good = parse('rule R {}');
    expect(good.ok).toBe(true);
    if (good.ok) expect(good.diagnostics).toEqual([]);

    const bad = parse('rule R {');
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.diagnostics.length).toBeGreaterThan(0);
      expect(bad.diagnostics[0]?.span.line).toBeGreaterThanOrEqual(1);
    }
  });

  it('[LANG-R008] reports directive, transform, duplicate, and index errors', () => {
    expect(parseFail('duration').code).toBe('LANG-E013');
    expect(parseFail('background 1 1').code).toBe('LANG-E013');
    expect(parseFail('rule R { rz 90 bogus }').code).toBe('LANG-E007');
    expect(parseFail('uniform u[-1] 1').code).toBe('LANG-E010');
    expect(parseFail('rule R {} rule R {}').code).toBe('LANG-E011');
    expect(parseFail('selector S hash\nselector S hash').code).toBe('LANG-E011');
    expect(parseFail('rule R { x 1.2.3 }').code).toBe('LANG-E012');
    expect(parseFail('selector R hash extra').code).toBe('LANG-E014');
    expect(parseFail('startshape R "x"').code).toBe('LANG-E009');
    expect(parseFail('selector R hash "x"').code).toBe('LANG-E009');
    expect(parseFail('startshape R - @param').code).toBe('LANG-E006');
    expect(parseFail('center - "x"').code).toBe('LANG-E009');
  });

  it('[LANG-R008] allows a rule and selector to share a name', () => {
    const ast = parseOk('rule R {} selector R hash');
    expect(ast.statements).toHaveLength(2);
  });
});
