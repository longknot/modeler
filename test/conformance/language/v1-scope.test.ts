import { describe, expect, it } from 'vitest';

import { parseFail } from '../../helpers.js';

describe('v1 scope', () => {
  it('[LANG-R009] rejects unknown directives, commands, and strategies', () => {
    expect(parseFail('fps 30').code).toBe('LANG-E009');
    expect(parseFail('rule R { WAT{} }').code).toBe('LANG-E009');
    expect(parseFail('selector R scale').code).toBe('LANG-E009');
    expect(parseFail('isosurface S { w 1 }').code).toBe('LANG-E009');
  });
});
