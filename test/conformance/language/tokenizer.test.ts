import { describe, expect, it } from 'vitest';

import { lex } from '../../../src/language/index.js';

describe('tokenizer', () => {
  it('[LANG-R001] classifies tokens and records line/column spans', () => {
    const { tokens, diagnostics } = lex('rule R { Vertex{x 1} } // note\n/* block */\n');
    expect(diagnostics).toEqual([]);

    const texts = tokens.map((token) => token.text);
    expect(texts).toContain('rule');
    expect(texts).toContain('Vertex');
    expect(texts).toContain('1');
    expect(texts).not.toContain('note');
    expect(texts).not.toContain('block');

    const vertex = tokens.find((token) => token.text === 'Vertex');
    if (vertex === undefined) throw new Error('missing Vertex token');
    expect(vertex.span.line).toBe(1);
    expect(vertex.span.column).toBeGreaterThan(0);
    expect(vertex.span.end).toBeGreaterThan(vertex.span.start);

    expect(tokens.at(-1)?.kind).toBe('eof');
  });

  it('[LANG-R001] classifies strings, directives, and punctuation', () => {
    const { tokens } = lex('@param x\n"hi" { }');
    const kinds = tokens.map((token) => token.kind);
    expect(kinds).toContain('directive');
    expect(kinds).toContain('string');
    expect(kinds).toContain('punctuation');

    const string = tokens.find((token) => token.kind === 'string');
    expect(string?.value).toBe('hi');

    const brace = tokens.find((token) => token.text === '{');
    if (brace === undefined) throw new Error('missing brace');
    expect(brace.span.line).toBe(2);
    expect(brace.span.column).toBeGreaterThan(1);
  });
});
