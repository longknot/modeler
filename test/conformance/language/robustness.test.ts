import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { parse, parseExpression } from '../../../src/language/index.js';

describe('parser robustness', () => {
  it('[LANG-R008] never throws on arbitrary source', () => {
    fc.assert(
      fc.property(fc.string(), (source) => {
        expect(() => parse(source)).not.toThrow();
      }),
      { numRuns: 200 },
    );
  });

  it('[EXPR-R006] never throws on arbitrary expression source', () => {
    fc.assert(
      fc.property(fc.string(), (source) => {
        expect(() => parseExpression(source)).not.toThrow();
      }),
      { numRuns: 200 },
    );
  });

  it('[LANG-R008] returns a diagnostic for deeply nested expressions', () => {
    const deep = `isosurface S { function { ${'('.repeat(5000)}1${')'.repeat(5000)} } }`;
    const result = parse(deep);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('EXPR-E007');
  });

  it('[LANG-R008] caps deeply nested calls without throwing', () => {
    const deep = `isosurface S { function { ${'sin('.repeat(5000)}1${')'.repeat(5000)} } }`;
    const result = parse(deep);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('EXPR-E007');
  });
});
