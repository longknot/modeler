import { describe, expect, it } from 'vitest';

import { lowerFail, lowerOk } from '../params/helpers.js';

function resolverFor(sources: Record<string, string>) {
  const calls: string[] = [];
  return {
    calls,
    resolve(spec: string): string | undefined {
      calls.push(spec);
      return sources[spec];
    },
  };
}

describe('module resolver', () => {
  it('[MOD-R001] resolves imports through the injected resolver', () => {
    const resolver = resolverFor({ mod: 'rule MOD { VERTEX }' });
    const result = lowerOk('startshape MOD\nimport "mod"', { resolver });

    expect(resolver.calls).toEqual(['mod']);
    expect(result.document.scene.rules.map((rule) => rule.name)).toEqual(['MOD']);
  });

  it('[MOD-R001] reports missing, undefined, non-string, and throwing resolvers', () => {
    expect(lowerFail('import "mod"').code).toBe('MOD-E001');
    expect(lowerFail('import "mod"', { resolver: { resolve: () => undefined } }).code).toBe(
      'MOD-E001',
    );
    expect(
      lowerFail('import "mod"', {
        resolver: { resolve: () => 42 as unknown as string },
      }).code,
    ).toBe('MOD-E001');
    expect(
      lowerFail('import "mod"', {
        resolver: {
          resolve: () => {
            throw new Error('boom');
          },
        },
      }).code,
    ).toBe('MOD-E001');
  });
});
