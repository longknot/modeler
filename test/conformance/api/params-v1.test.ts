import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { expectModelerError, fakeBackend } from './helpers.js';

describe('public api v1 params', () => {
  it('[API-R007] returns empty typed metadata and an empty preset map', () => {
    const view = createModeler({ backend: fakeBackend(), params: { a: 1 } });
    expect(view.getParams()).toEqual([]);
    expect(view.getPresets()).toEqual({});
    view.dispose();
  });

  it('[API-R007] exposes metadata from the last successful compile and clears it on failure', () => {
    const view = createModeler({ backend: fakeBackend() });
    const source = 'startshape R\nparam int count = 2\npreset big { count = 4 }\nrule R { VERTEX }';
    expect(view.compile(source).ok).toBe(true);
    expect(view.getParams()).toEqual([
      { name: 'count', type: 'int', defaultValue: 2, min: null, max: null, items: null },
    ]);
    expect(view.getPresets()).toEqual({ big: { count: 4 } });

    const presets = view.getPresets() as Record<string, Record<string, number>>;
    presets.big = { count: 99 };
    expect(view.getPresets()).toEqual({ big: { count: 4 } });

    expect(view.compile('param int broken = 1.5').ok).toBe(false);
    expect(view.getParams()).toEqual([]);
    expect(view.getPresets()).toEqual({});
    view.dispose();
  });

  it('[API-R007] stores a shallow copy of the params map', () => {
    const view = createModeler({ backend: fakeBackend() });
    const input = { a: 1, b: true, c: 'x' };
    view.setParams(input);
    const first = view.getParamValues();
    expect(first).toEqual(input);
    (first as Record<string, number>).a = 99;
    expect(view.getParamValues()).toEqual({ a: 1, b: true, c: 'x' });
    const second = view.getParamValues();
    (second as Record<string, number>).b = 99;
    expect(view.getParamValues()).toEqual({ a: 1, b: true, c: 'x' });
    expect(input).toEqual({ a: 1, b: true, c: 'x' });
    view.dispose();
  });

  it('[API-R007] rejects non-primitive and non-finite param values', () => {
    const view = createModeler({ backend: fakeBackend() });
    expectModelerError(() => view.setParams({ nested: {} as never }), 'API-E004');
    expectModelerError(() => view.setParams({ list: [1] as never }), 'API-E004');
    expectModelerError(() => view.setParams({ nan: Number.NaN }), 'API-E004');
    expectModelerError(
      () => createModeler({ backend: fakeBackend(), params: { inf: Number.POSITIVE_INFINITY } }),
      'API-E004',
    );
    view.dispose();
  });
});
