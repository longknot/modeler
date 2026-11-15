import { describe, expect, it } from 'vitest';

import { lowerFail, lowerOk } from '../params/helpers.js';

describe('module determinism', () => {
  it('[MOD-R004] resolves in source order and repeats byte-identically', () => {
    const calls: string[] = [];
    const resolver = {
      resolve(spec: string): string | undefined {
        calls.push(spec);
        return {
          a: 'rule A { VERTEX }',
          b: 'rule B { VERTEX }',
        }[spec];
      },
    };
    const source = 'import "a"\nimport "b"\nrule MAIN { VERTEX }';

    const first = lowerOk(source, { resolver });
    const firstCalls = [...calls];
    calls.length = 0;
    const second = lowerOk(source, { resolver });

    expect(firstCalls).toEqual(['a', 'b']);
    expect(calls).toEqual(['a', 'b']);
    expect(first.document).toEqual(second.document);
    expect(first.params).toEqual(second.params);
    expect(first.presets).toEqual(second.presets);
    expect(first.document.scene.rules.map((rule) => rule.name)).toEqual(['A', 'B', 'MAIN']);
  });

  it('[MOD-R004] rejects duplicate identities and diamonds deterministically', () => {
    const calls: string[] = [];
    const resolver = {
      resolve(spec: string): string | undefined {
        calls.push(spec);
        return {
          a: 'rule A { VERTEX }',
          b: 'import "d"',
          c: 'import "d"',
          d: 'rule D { VERTEX }',
        }[spec];
      },
    };
    expect(lowerFail('import "a"\nimport "a"', { resolver })).toMatchObject({
      code: 'MOD-E003',
      sourceId: 0,
    });
    expect(calls).toEqual(['a']);

    calls.length = 0;
    const diamond = lowerFail('import "b"\nimport "c"', { resolver });
    expect(diamond).toMatchObject({ code: 'MOD-E003', sourceId: 3 });
    expect(calls).toEqual(['b', 'd', 'c']);
  });
});
