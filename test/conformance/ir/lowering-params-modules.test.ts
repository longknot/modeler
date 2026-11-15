import { describe, expect, it } from 'vitest';

import type { LowerOptions } from '../../../src/language/index.js';
import { parse } from '../../../src/language/index.js';
import { lowerProgram } from '../../../src/language/index.js';

function lower(source: string, options: LowerOptions = {}) {
  const parsed = parse(source);
  if (!parsed.ok) throw new Error('parse failed');
  return lowerProgram(parsed.ast, source, options);
}

describe('lowering parameters and modules', () => {
  it('[IR-R020] binds params, resolves references, and returns metadata', () => {
    const result = lower(
      'param float size = 1\nparam int count = 2 [1, 4]\npreset big { size = 3 }\nrule R { x $size }',
      { params: { size: 2.5 } },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.document.scene.paramValues).toEqual({ size: 2.5, count: 2 });
    expect(result.params.map((param) => param.name)).toEqual(['size', 'count']);
    expect(result.presets).toHaveLength(1);
    const rule = result.document.scene.rules[0];
    expect(rule?.body.items[0]).toMatchObject({ kind: 'transform', value: 2.5 });
  });

  it('[IR-R020] flattens imports and keeps per-source refs', () => {
    const main = 'import "mod"\nstartshape MOD';
    const module = 'rule MOD { VERTEX }';
    const result = lower(main, {
      resolver: { resolve: (spec: string) => (spec === 'mod' ? module : undefined) },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.document.scene.sources).toHaveLength(2);
    expect(result.document.scene.sources[1]).toMatchObject({ id: 1, uri: 'mod' });
    expect(result.document.scene.rules[0]?.source?.sourceId).toBe(1);
  });

  it('[IR-R021] returns imported parse and resolver failures as coded values', () => {
    const parseError = lower('import "bad"', {
      resolver: { resolve: () => 'rule R {' },
    });
    expect(parseError.ok).toBe(false);
    if (!parseError.ok) {
      expect(parseError.diagnostics[0]).toMatchObject({ code: 'LANG-E001', sourceId: 1 });
    }

    const resolverError = lower('import "missing"', {
      resolver: {
        resolve: () => {
          throw new Error('nope');
        },
      },
    });
    expect(resolverError.ok).toBe(false);
    if (!resolverError.ok) expect(resolverError.diagnostics[0]?.code).toBe('MOD-E001');
  });

  it('[IR-R021] keeps IR validation paths', () => {
    const result = lower('isosurface S { xyz -1 1 0 }');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.diagnostics[0]).toMatchObject({ code: 'IR-E002' });
      expect(result.diagnostics[0]?.path).toBeDefined();
    }
  });
});
