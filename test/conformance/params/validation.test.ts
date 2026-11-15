import { describe, expect, it } from 'vitest';

import { lowerFail, lowerOk } from './helpers.js';

describe('parameter validation', () => {
  it('[PARAM-R004] uses defaults when values are missing', () => {
    const result = lowerOk('param int count = 7 [1, 10]', { params: {} });
    expect(result.document.scene.paramValues).toEqual({ count: 7 });
  });

  it('[PARAM-R004] rejects type mismatches and out-of-range values', () => {
    const cases: Array<[string, Record<string, number | boolean | string>]> = [
      ['param int count = 2', { count: 2.5 }],
      ['param int count = 2', { count: true }],
      ['param float ratio = 1', { ratio: 'x' }],
      ['param bool enabled = true', { enabled: 1 }],
      ['param enum style = fast { fast, slow }', { style: 'other' }],
      ['param int count = 2 [1, 10]', { count: 11 }],
      ['param float ratio = 1 [0, 1]', { ratio: -0.1 }],
    ];
    for (const [source, params] of cases) {
      expect(lowerFail(source, { params }).code).toBe('PARAM-E002');
    }
  });

  it('[PARAM-R004] rejects unknown supplied parameters', () => {
    expect(lowerFail('param int count = 1', { params: { missing: 1 } }).code).toBe('PARAM-E003');
  });

  it('[PARAM-R004] treats prototype-named parameters as ordinary own keys', () => {
    const defaults = lowerOk('param int __proto__ = 2\nparam int toString = 3');
    expect(Object.entries(defaults.document.scene.paramValues ?? {}).sort()).toEqual([
      ['__proto__', 2],
      ['toString', 3],
    ]);

    const supplied = lowerOk('param int toString = 1', { params: { toString: 4 } });
    expect(Object.entries(supplied.document.scene.paramValues ?? {})).toEqual([['toString', 4]]);

    const unknown = lowerOk('param int a = 1', { params: { a: 2 } });
    expect(Object.entries(unknown.document.scene.paramValues ?? {})).toEqual([['a', 2]]);
  });

  it('[PARAM-R004] rejects invalid declarations with PARAM-E001', () => {
    const invalid = [
      'param power energy = 1',
      'param int a = 1\nparam int a = 2',
      'param int a = 1.5',
      'param bool a = 1',
      'param enum a = red',
      'param enum a = red { }',
      'param enum a = red { red, red }',
      'param enum a = other { red, blue }',
      'param bool a = true [0, 1]',
      'param int a = 1 { one }',
      'param int a = 5 [1, 3]',
      'param int a = 1 [1.5, 3]',
    ];
    for (const source of invalid) {
      expect(lowerFail(source).code).toBe('PARAM-E001');
    }
  });
});
