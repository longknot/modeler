import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';

const SOURCE = `
  startshape R
  param int count = 2 [1, 8]
  param enum style = fast { fast, slow }
  preset quick { count = 4, style = slow }
  rule R { VERTEX }
`;

describe('parameter metadata API', () => {
  it('[PARAM-R005] exposes declarations through getParams and getPresets', () => {
    const view = createModeler({ backend: fakeBackend() });
    expect(view.getParams()).toEqual([]);
    expect(view.getPresets()).toEqual({});
    expect(view.compile(SOURCE).ok).toBe(true);

    expect(view.getParams()).toEqual([
      {
        name: 'count',
        type: 'int',
        defaultValue: 2,
        min: 1,
        max: 8,
        items: null,
      },
      {
        name: 'style',
        type: 'enum',
        defaultValue: 'fast',
        min: null,
        max: null,
        items: ['fast', 'slow'],
      },
    ]);
    expect(view.getPresets()).toEqual({ quick: { count: 4, style: 'slow' } });

    const params = view.getParams();
    const items = params[1]?.items;
    if (items !== null && items !== undefined) (items as string[]).push('other');
    expect(view.getParams()[1]?.items).toEqual(['fast', 'slow']);

    const presets = view.getPresets() as Record<string, Record<string, number | string>>;
    presets.quick = { count: 99 };
    expect(view.getPresets()).toEqual({ quick: { count: 4, style: 'slow' } });
    view.dispose();
  });

  it('[PARAM-R005] exposes prototype-named presets as own keys', () => {
    const view = createModeler({ backend: fakeBackend() });
    expect(
      view.compile('startshape R\nparam int a = 1\npreset __proto__ { a = 2 }\nrule R { VERTEX }')
        .ok,
    ).toBe(true);
    const presets = view.getPresets() as Record<string, unknown>;
    expect(Object.hasOwn(presets, '__proto__')).toBe(true);
    expect(presets.__proto__).toEqual({ a: 2 });
    view.dispose();
  });

  it('[PARAM-R005] applies preset values on the next compile', () => {
    const view = createModeler({ backend: fakeBackend() });
    const source =
      'param float size = 1\npreset big { size = 4 }\nstartshape R\nrule R { LINETO { x $size } }';
    expect(view.compile(source).ok).toBe(true);
    const before = view.exportSTL();

    const preset = view.getPresets().big;
    expect(preset).toEqual({ size: 4 });
    if (preset !== undefined) view.setParams(preset);
    expect(view.getParamValues()).toEqual({ size: 4 });
    // setParams does not invalidate the compiled state.
    expect(() => view.exportSTL()).not.toThrow();
    expect(view.compile(source).ok).toBe(true);
    expect(view.getParamValues()).toEqual({ size: 4 });
    expect(view.getPresets()).toEqual({ big: { size: 4 } });
    expect(Array.from(view.exportSTL())).not.toEqual(Array.from(before));
    view.dispose();
  });

  it('[PARAM-R005] clears metadata after a failed compile', () => {
    const view = createModeler({ backend: fakeBackend() });
    expect(view.compile(SOURCE).ok).toBe(true);
    expect(view.getParams()).toHaveLength(2);
    expect(view.compile('param int broken = 1.5').ok).toBe(false);
    expect(view.getParams()).toEqual([]);
    expect(view.getPresets()).toEqual({});
    view.dispose();
  });
});
