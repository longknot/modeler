import { describe, expect, it } from 'vitest';

import { lowerOk } from './helpers.js';

describe('parameter binding', () => {
  it('[PARAM-R003] binds defaults into SceneDef.paramValues', () => {
    const result = lowerOk(`
      param int protons = 2
      param float speed = 1.5
      param bool enabled = false
      param enum style = fast { fast, slow }
    `);

    expect(result.document.scene.paramValues).toEqual({
      protons: 2,
      speed: 1.5,
      enabled: false,
      style: 'fast',
    });
  });

  it('[PARAM-R003] binds supplied values without rewriting source text', () => {
    const source = 'param float size = 1\nrule R { x $size }';
    const result = lowerOk(source, { params: { size: 3 } });

    expect(result.document.scene.paramValues).toEqual({ size: 3 });
    const rule = result.document.scene.rules[0];
    const item = rule?.body.items[0];
    expect(item).toMatchObject({ kind: 'transform', key: 'x', value: 3 });
    expect(source).toContain('$size');
  });

  it('[PARAM-R003] omits paramValues when there are no declarations', () => {
    const result = lowerOk('rule R { VERTEX }');
    expect(result.document.scene.paramValues).toBeUndefined();
  });
});
