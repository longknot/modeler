import { describe, expect, it } from 'vitest';

import { lowerOk } from './helpers.js';

describe('parameter declarations', () => {
  it('[PARAM-R001] exposes typed metadata with defaults, ranges, and enum items', () => {
    const result = lowerOk(`
      param int protons = 2 [1, 10]
      param float speed = 1.5 [0, 5]
      param bool enabled = true
      param enum style = fast { fast, slow }
    `);

    expect(result.params).toEqual([
      {
        name: 'protons',
        type: 'int',
        defaultValue: 2,
        min: 1,
        max: 10,
        items: null,
        source: expect.any(Object),
      },
      {
        name: 'speed',
        type: 'float',
        defaultValue: 1.5,
        min: 0,
        max: 5,
        items: null,
        source: expect.any(Object),
      },
      {
        name: 'enabled',
        type: 'bool',
        defaultValue: true,
        min: null,
        max: null,
        items: null,
        source: expect.any(Object),
      },
      {
        name: 'style',
        type: 'enum',
        defaultValue: 'fast',
        min: null,
        max: null,
        items: ['fast', 'slow'],
        source: expect.any(Object),
      },
    ]);
  });

  it('[PARAM-R001] accepts negative signed defaults and bounds', () => {
    const result = lowerOk('param float offset = -2.5 [-10, -1]');
    expect(result.params[0]).toMatchObject({ defaultValue: -2.5, min: -10, max: -1 });
  });
});
