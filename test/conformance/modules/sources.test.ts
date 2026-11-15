import { describe, expect, it } from 'vitest';

import { lowerFail, lowerOk } from '../params/helpers.js';

describe('module sources', () => {
  it('[MOD-R003] assigns main and imported source identities', () => {
    const main = 'startshape MAIN\nimport "mod"\nrule MAIN { VERTEX }';
    const module = 'rule MOD { VERTEX }';
    const result = lowerOk(main, {
      uri: 'memory://main.mdg',
      resolver: { resolve: (spec) => (spec === 'mod' ? module : undefined) },
    });

    expect(result.document.scene.sources).toEqual([
      { id: 0, uri: 'memory://main.mdg', length: main.length, hash: null },
      { id: 1, uri: 'mod', length: module.length, hash: null },
    ]);
    const mainRule = result.document.scene.rules.find((rule) => rule.name === 'MAIN');
    const modRule = result.document.scene.rules.find((rule) => rule.name === 'MOD');
    expect(mainRule?.source?.sourceId).toBe(0);
    expect(modRule?.source?.sourceId).toBe(1);
  });

  it('[MOD-R003] assigns pre-order ids to nested imports', () => {
    const result = lowerOk('import "a"', {
      resolver: {
        resolve: (spec) => ({ a: 'import "b"\nrule A { VERTEX }', b: 'rule B { VERTEX }' })[spec],
      },
    });
    expect(result.document.scene.sources.map((source) => source.uri)).toEqual([null, 'a', 'b']);
    const ids = Object.fromEntries(
      result.document.scene.rules.map((rule) => [rule.name, rule.source?.sourceId]),
    );
    expect(ids).toEqual({ A: 1, B: 2 });
  });

  it('[MOD-R003] reports preset errors in the importing source', () => {
    const main = 'param int a = 1\npreset mainp { a = 1 }\nimport "mod"';
    const module = 'param int b = 2\npreset bad { b = 2.5 }';
    const result = lowerFail(main, {
      resolver: { resolve: (spec) => (spec === 'mod' ? module : undefined) },
    });
    expect(result.code).toBe('PARAM-E004');
    expect(result.sourceId).toBe(1);
  });

  it('[MOD-R003] enforces flat parameter, preset, and selector namespaces', () => {
    const duplicateParam = lowerFail('param int a = 1\nimport "mod"', {
      resolver: { resolve: () => 'param int a = 2' },
    });
    expect(duplicateParam).toMatchObject({ code: 'PARAM-E001', sourceId: 1 });

    const duplicatePreset = lowerFail('param int a = 1\npreset p { a = 1 }\nimport "mod"', {
      resolver: { resolve: () => 'preset p { a = 2 }' },
    });
    expect(duplicatePreset).toMatchObject({ code: 'PARAM-E004', sourceId: 1 });

    const duplicateSelector = lowerFail('selector S hash\nimport "mod"', {
      resolver: { resolve: () => 'selector S depth' },
    });
    expect(duplicateSelector).toMatchObject({ code: 'LANG-E011', sourceId: 1 });
  });

  it('[MOD-R003] keeps the imported LANG code and sourceId for parse errors', () => {
    const result = lowerFail('import "bad"', {
      resolver: { resolve: () => 'rule R {' },
    });
    expect(result.code).toBe('LANG-E001');
    expect(result.sourceId).toBe(1);
  });
});
