import { describe, expect, it } from 'vitest';

import { parse } from '../../../src/language/index.js';
import { parseFail } from '../../helpers.js';

describe('parser errors', () => {
  it('[LANG-R002] reports coded diagnostics with spans', () => {
    const block = parseFail('rule R {');
    expect(block.code).toBe('LANG-E001');
    expect(block.span.line).toBe(1);

    expect(parseFail('/*').code).toBe('LANG-E003');
    expect(parseFail('startshape "x').code).toBe('LANG-E002');
  });

  it('[LANG-R002] never throws for malformed source', () => {
    expect(() => parse('rule {')).not.toThrow();
    expect(parse('rule {').ok).toBe(false);
  });

  it('[LANG-R002] accepts empty input and enforces the 256-block nesting cap', () => {
    const empty = parse('');
    expect(empty.ok).toBe(true);
    if (empty.ok) expect(empty.ast.statements).toEqual([]);

    const nested = (frames: number): string =>
      `rule R {${' FRAME {'.repeat(frames)} VERTEX ${'}'.repeat(frames)}}`;

    expect(parse(nested(255)).ok).toBe(true);
    expect(parseFail(nested(256)).code).toBe('LANG-E005');
  });
});
