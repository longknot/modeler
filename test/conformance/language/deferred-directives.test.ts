import { describe, expect, it } from 'vitest';

import { parseFail } from '../../helpers.js';

describe('deferred directives', () => {
  it('[LANG-R006] rejects @ directives with LANG-E006', () => {
    expect(parseFail('@param int x 0 1').code).toBe('LANG-E006');
    expect(parseFail('rule R { @ifdef X VERTEX @endif }').code).toBe('LANG-E006');
  });

  it('[LANG-R006] rejects @ directives in every grammar context', () => {
    expect(parseFail('isosurface S { @param }').code).toBe('LANG-E006');
    expect(parseFail('isosurface S { function { x + @param } }').code).toBe('LANG-E006');
    expect(parseFail('startshape R @param').code).toBe('LANG-E006');
    expect(parseFail('selector R hash @param').code).toBe('LANG-E006');
    expect(parseFail('rule @param {}').code).toBe('LANG-E006');
    expect(parseFail('uniform u[@param] 1').code).toBe('LANG-E006');
    expect(parseFail('uniform u[-@param] 1').code).toBe('LANG-E006');
    expect(parseFail('duration - @param').code).toBe('LANG-E006');
    expect(parseFail('background 1 1 - @param').code).toBe('LANG-E006');
    expect(parseFail('rule R - @param {}').code).toBe('LANG-E006');
    expect(parseFail('uniform u - @param').code).toBe('LANG-E006');
    expect(parseFail('uniform u[1] - @param').code).toBe('LANG-E006');
    expect(parseFail('uniform u[1] + @param').code).toBe('LANG-E006');
  });
});
