export interface Span {
  readonly start: number;
  readonly end: number;
  readonly line: number;
  readonly column: number;
}

export type TokenKind = 'identifier' | 'number' | 'string' | 'directive' | 'punctuation' | 'eof';

export interface Token {
  readonly kind: TokenKind;
  readonly text: string;
  readonly value: number | string | null;
  readonly span: Span;
}

export function makeSpan(start: Span, end: Span): Span {
  return {
    start: start.start,
    end: end.end,
    line: start.line,
    column: start.column,
  };
}
