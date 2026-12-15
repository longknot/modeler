import { expect, it } from 'vitest';
import { parse } from '../../../src/language/index.js';

it('[LANG-R033] parses the rigid sweep check mode and locates invalid values', () => {
  for (const value of ['strict', 'relaxed']) {
    expect(parse(`rigidchecks ${value}`)).toMatchObject({
      ok: true,
      ast: {
        statements: [
          { kind: 'directive', name: 'rigidchecks', values: [{ kind: 'identifier', value }] },
        ],
      },
    });
  }
  for (const [suffix, column] of [
    ['', 1],
    [' off', 13],
    [' 1', 13],
    [' Relaxed', 13],
  ] as const) {
    expect(parse(`rigidchecks${suffix}`)).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'LANG-E013', span: { line: 1, column } }],
    });
  }
});
