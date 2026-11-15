import type { Span } from './token.js';

export interface Diagnostic {
  readonly code: string;
  readonly message: string;
  readonly span: Span;
}

export class ParseFailure extends Error {
  readonly diagnostic: Diagnostic;

  constructor(diagnostic: Diagnostic) {
    super(diagnostic.message);
    this.name = 'ParseFailure';
    this.diagnostic = diagnostic;
  }
}

export function fail(code: string, message: string, span: Span): never {
  throw new ParseFailure({ code, message, span });
}
