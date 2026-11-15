import { describe, expect, it } from 'vitest';

import { lowerFail, lowerOk } from './helpers.js';

describe('presets', () => {
  it('[PARAM-R002] validates and exposes named parameter-value sets', () => {
    const result = lowerOk(`
      param int protons = 2 [1, 10]
      param enum style = fast { fast, slow }
      preset quick { protons = 4, style = slow }
      preset slow { protons = 1 }
    `);

    expect(result.presets).toEqual([
      {
        name: 'quick',
        values: { protons: 4, style: 'slow' },
        source: expect.any(Object),
      },
      { name: 'slow', values: { protons: 1 }, source: expect.any(Object) },
    ]);
  });

  it('[PARAM-R002] rejects presets that violate their declarations', () => {
    const invalid = [
      'param int a = 1\npreset p { missing = 2 }',
      'param int a = 1\npreset p { a = 2, a = 3 }',
      'param int a = 1\npreset p { a = 1.5 }',
      'param int a = 1 [1, 3]\npreset p { a = 9 }',
      'param int a = 1\nparam int b = 2\npreset p { a = 1 }\npreset p { b = 2 }',
    ];
    for (const source of invalid) {
      expect(lowerFail(source).code).toBe('PARAM-E004');
    }
  });
});
