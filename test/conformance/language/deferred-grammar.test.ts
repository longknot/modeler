import { describe, expect, it } from 'vitest';

import { parseFail } from '../../helpers.js';

describe('deferred grammar', () => {
  it('[LANG-R012] rejects deferred constructs with LANG-E009', () => {
    const sources = [
      'rule R : bone { }',
      'rule R * bone { }',
      'rule R { 8/8*[rz 360] VERTEX{} }',
      'namespace n',
      'function f {}',
      'rule R { rotate 90 }',
    ];

    for (const source of sources) {
      expect(parseFail(source).code).toBe('LANG-E009');
    }
  });

  it('[LANG-R012] rejects deferred uniform references and strings', () => {
    expect(parseFail('uniform u R pos').code).toBe('LANG-E009');
    expect(parseFail('uniform u SomeRule color').code).toBe('LANG-E009');
    expect(parseFail('startshape "x"').code).toBe('LANG-E009');
    expect(parseFail('rule "x" {}').code).toBe('LANG-E009');
    expect(parseFail('uniform u["x"] 1').code).toBe('LANG-E009');
    expect(parseFail('uniform u[- "x"] 1').code).toBe('LANG-E009');
    expect(parseFail('duration - "x"').code).toBe('LANG-E009');
    expect(parseFail('background 1 1 - "x"').code).toBe('LANG-E009');
    expect(parseFail('rule R - "x" {}').code).toBe('LANG-E009');
    expect(parseFail('uniform u - "x"').code).toBe('LANG-E009');
    expect(parseFail('uniform u[1] - "x"').code).toBe('LANG-E009');
    expect(parseFail('uniform u[1] + "x"').code).toBe('LANG-E009');
  });
});
