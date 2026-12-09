import { describe, expect, it } from 'vitest';

import { firstRule, parseFail, parseOk } from '../../helpers.js';

describe('repeat expressions', () => {
  it('[LANG-R018] parses count/total repeats, zero passes, and nested targets', () => {
    const rule = firstRule(
      parseOk(`
        rule R {
          8/8*[rz 360] VERTEX{x 1}
          2*{x 1} { VERTEX LINETO }
          3/6*{ry 10} 2/2*[z 1] FRAME{}
        }
      `),
    );

    expect(rule.body.items[0]).toMatchObject({
      kind: 'repeat',
      count: 8,
      total: 8,
      includeZero: true,
    });
    expect(
      rule.body.items[0]?.kind === 'repeat' ? rule.body.items[0].transforms[0] : null,
    ).toMatchObject({
      kind: 'transform',
      key: 'rz',
    });
    expect(rule.body.items[1]).toMatchObject({
      kind: 'repeat',
      count: 2,
      total: 1,
      includeZero: false,
    });
    expect(rule.body.items[2]).toMatchObject({ kind: 'repeat', count: 3, total: 6 });
    expect(
      rule.body.items[2]?.kind === 'repeat' ? rule.body.items[2].body.items[0] : null,
    ).toMatchObject({ kind: 'repeat', count: 2, total: 2, includeZero: true });
  });

  it('[LANG-R018] parses a /total form without a count and parameter counts', () => {
    const rule = firstRule(
      parseOk(`
        param int n = 4
        rule R {
          /$n*{x 1} VERTEX
          $n/2*{y 1} VERTEX
        }
      `),
    );

    expect(rule.body.items[0]).toMatchObject({
      kind: 'repeat',
      count: null,
      totalParam: 'n',
      includeZero: false,
    });
    expect(rule.body.items[1]).toMatchObject({
      kind: 'repeat',
      countParam: 'n',
      total: 2,
    });
  });

  it('[LANG-R018] rejects malformed repeat expressions', () => {
    expect(parseFail('rule R { 8 VERTEX }').code).toBe('LANG-E009');
    expect(parseFail('rule R { 8/8 VERTEX }').code).toBe('LANG-E009');
    expect(parseFail('rule R { /8*[x 1] }').code).toBe('LANG-E009');
  });
});
