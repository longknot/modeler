import type { Diagnostic } from './diagnostics.js';
import type { Span, Token, TokenKind } from './token.js';

export interface LexResult {
  readonly tokens: readonly Token[];
  readonly diagnostics: readonly Diagnostic[];
}

const PUNCTUATION: ReadonlySet<string> = new Set([
  '\\',
  '{',
  '}',
  '[',
  ']',
  '(',
  ')',
  ',',
  '*',
  ':',
  '~',
  '/',
  '+',
  '-',
  '^',
  '%',
  '$',
  '=',
]);

export function lex(source: string): LexResult {
  return new Lexer(source).run();
}

class Lexer {
  private index = 0;
  private line = 1;
  private column = 1;
  private readonly tokens: Token[] = [];
  private readonly diagnostics: Diagnostic[] = [];

  constructor(private readonly source: string) {}

  run(): LexResult {
    this.scan();
    this.tokens.push({ kind: 'eof', text: '', value: null, span: this.currentSpan() });
    return { tokens: this.tokens, diagnostics: this.diagnostics };
  }

  private currentSpan(): Span {
    return { start: this.index, end: this.index, line: this.line, column: this.column };
  }

  private spanFrom(startOffset: number, startLine: number, startColumn: number): Span {
    return { start: startOffset, end: this.index, line: startLine, column: startColumn };
  }

  private peek(offset = 0): string {
    return this.source[this.index + offset] ?? '';
  }

  private advance(): string {
    const ch = this.peek();
    if (ch === '') return '';
    this.index++;
    if (ch === '\n') {
      this.line++;
      this.column = 1;
    } else {
      this.column++;
    }
    return ch;
  }

  private isAtEnd(): boolean {
    return this.index >= this.source.length;
  }

  private push(
    kind: TokenKind,
    text: string,
    value: number | string | null,
    startOffset: number,
    startLine: number,
    startColumn: number,
  ): void {
    this.tokens.push({
      kind,
      text,
      value,
      span: this.spanFrom(startOffset, startLine, startColumn),
    });
  }

  private scan(): void {
    while (!this.isAtEnd()) {
      this.skipTrivia();
      if (this.isAtEnd()) break;

      const startOffset = this.index;
      const startLine = this.line;
      const startColumn = this.column;
      const ch = this.peek();

      if (ch === '@') {
        this.advance();
        const name = this.readIdentifierText();
        this.push('directive', name, null, startOffset, startLine, startColumn);
        continue;
      }
      if (isIdentifierStart(ch)) {
        const text = this.readIdentifierText();
        this.push('identifier', text, null, startOffset, startLine, startColumn);
        continue;
      }
      if (isDigit(ch) || (ch === '.' && isDigit(this.peek(1)))) {
        this.scanNumber(startOffset, startLine, startColumn);
        continue;
      }
      if (ch === '"' || ch === "'") {
        this.scanString(ch, startOffset, startLine, startColumn);
        continue;
      }
      if (PUNCTUATION.has(ch)) {
        this.advance();
        this.push('punctuation', ch, null, startOffset, startLine, startColumn);
        continue;
      }

      this.advance();
      this.diagnostics.push({
        code: 'LANG-E014',
        message: `Unexpected character "${ch}"`,
        span: this.spanFrom(startOffset, startLine, startColumn),
      });
    }
  }

  private skipTrivia(): void {
    for (;;) {
      const ch = this.peek();
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
        this.advance();
        continue;
      }
      if (ch === '/' && this.peek(1) === '/') {
        this.advance();
        this.advance();
        while (!this.isAtEnd() && this.peek() !== '\n') this.advance();
        continue;
      }
      if (ch === '/' && this.peek(1) === '*') {
        const startOffset = this.index;
        const startLine = this.line;
        const startColumn = this.column;
        this.advance();
        this.advance();
        let closed = false;
        while (!this.isAtEnd()) {
          if (this.peek() === '*' && this.peek(1) === '/') {
            this.advance();
            this.advance();
            closed = true;
            break;
          }
          this.advance();
        }
        if (!closed) {
          this.diagnostics.push({
            code: 'LANG-E003',
            message: 'Unterminated block comment',
            span: this.spanFrom(startOffset, startLine, startColumn),
          });
        }
        continue;
      }
      break;
    }
  }

  private readIdentifierText(): string {
    let text = '';
    while (isIdentifierPart(this.peek())) text += this.advance();
    return text;
  }

  private readDigits(): void {
    while (isDigit(this.peek())) this.advance();
  }

  private scanNumber(startOffset: number, startLine: number, startColumn: number): void {
    if (this.peek() === '.') {
      this.advance();
      this.readDigits();
    } else {
      this.readDigits();
      if (this.peek() === '.') {
        this.advance();
        this.readDigits();
      }
    }

    if (this.peek() === 'e' || this.peek() === 'E') {
      this.advance();
      if (this.peek() === '+' || this.peek() === '-') this.advance();
      if (!isDigit(this.peek())) {
        this.diagnostics.push({
          code: 'LANG-E012',
          message: 'Invalid exponent in numeric literal',
          span: this.spanFrom(startOffset, startLine, startColumn),
        });
      } else {
        this.readDigits();
      }
    }

    const raw = this.source.slice(startOffset, this.index);
    if (isIdentifierStart(this.peek()) || (this.peek() === '.' && isDigit(this.peek(1)))) {
      this.diagnostics.push({
        code: 'LANG-E012',
        message: `Invalid numeric literal "${raw}"`,
        span: this.spanFrom(startOffset, startLine, startColumn),
      });
    }

    const value = Number(raw);
    if (!Number.isFinite(value)) {
      this.diagnostics.push({
        code: 'LANG-E012',
        message: `Invalid numeric literal "${raw}"`,
        span: this.spanFrom(startOffset, startLine, startColumn),
      });
    }
    this.push('number', raw, value, startOffset, startLine, startColumn);
  }

  private scanString(
    quote: string,
    startOffset: number,
    startLine: number,
    startColumn: number,
  ): void {
    this.advance();
    let value = '';
    let closed = false;
    while (!this.isAtEnd()) {
      const ch = this.advance();
      if (ch === '\\') {
        if (!this.isAtEnd()) value += this.advance();
        continue;
      }
      if (ch === quote) {
        closed = true;
        break;
      }
      value += ch;
    }
    if (!closed) {
      this.diagnostics.push({
        code: 'LANG-E002',
        message: 'Unterminated string',
        span: this.spanFrom(startOffset, startLine, startColumn),
      });
    }
    this.push('string', value, value, startOffset, startLine, startColumn);
  }
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isIdentifierStart(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
}

function isIdentifierPart(ch: string): boolean {
  return isIdentifierStart(ch) || isDigit(ch) || ch === '.';
}
