import type { Diagnostic } from './diagnostics.js';
import { ParseFailure, fail } from './diagnostics.js';
import { lex } from './lexer.js';
import { type Span, type Token, makeSpan } from './token.js';

export type UnaryOperator = '+' | '-';
export type BinaryOperator = '+' | '-' | '*' | '/' | '%' | '^';
export type VariableName = 'x' | 'y' | 'z';

export interface NumberExpression {
  readonly kind: 'number';
  readonly value: number;
  readonly span: Span;
}

export interface VariableExpression {
  readonly kind: 'variable';
  readonly name: VariableName;
  readonly span: Span;
}

export interface UnaryExpression {
  readonly kind: 'unary';
  readonly operator: UnaryOperator;
  readonly operand: ExprNode;
  readonly span: Span;
}

export interface BinaryExpression {
  readonly kind: 'binary';
  readonly operator: BinaryOperator;
  readonly left: ExprNode;
  readonly right: ExprNode;
  readonly span: Span;
}

export interface CallExpression {
  readonly kind: 'call';
  readonly name: string;
  readonly args: readonly ExprNode[];
  readonly span: Span;
}

export type ExprNode =
  | NumberExpression
  | VariableExpression
  | UnaryExpression
  | BinaryExpression
  | CallExpression;

export type ExprDiagnostic = Diagnostic;

export type ExpressionResult =
  | { readonly ok: true; readonly ast: ExprNode; readonly diagnostics: readonly [] }
  | { readonly ok: false; readonly ast: null; readonly diagnostics: readonly ExprDiagnostic[] };

export interface Environment {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ParsedExpression {
  readonly node: ExprNode;
  readonly index: number;
}

const FUNCTION_ARITY: Readonly<Record<string, number>> = {
  sin: 1,
  cos: 1,
  tan: 1,
  asin: 1,
  acos: 1,
  atan: 1,
  atan2: 2,
  exp: 1,
  log: 1,
  sqrt: 1,
  abs: 1,
  pow: 2,
  min: 2,
  max: 2,
  floor: 1,
  ceil: 1,
};

const VARIABLES: ReadonlySet<string> = new Set(['x', 'y', 'z']);

const MAX_EXPRESSION_DEPTH = 256;

export function parseExpression(source: string): ExpressionResult {
  const { tokens, diagnostics } = lex(source);
  if (diagnostics.length > 0) {
    return {
      ok: false,
      ast: null,
      diagnostics: diagnostics.map(toExpressionDiagnostic),
    };
  }

  try {
    const first = tokens[0];
    if (first === undefined || first.kind === 'eof') {
      fail('EXPR-E006', 'Empty expression', first?.span ?? emptySpan());
    }

    const parser = new ExpressionParser(tokens, 0, 'EXPR-E001');
    const ast = parser.parse();
    const trailing = tokens[parser.position];
    if (trailing !== undefined && trailing.kind !== 'eof') {
      fail('EXPR-E005', 'Trailing tokens after expression', trailing.span);
    }
    return { ok: true, ast, diagnostics: [] };
  } catch (error) {
    if (error instanceof ParseFailure) {
      return { ok: false, ast: null, diagnostics: [error.diagnostic] };
    }
    throw error;
  }
}

export function parseExpressionTokens(
  tokens: readonly Token[],
  start: number,
  directiveCode = 'LANG-E006',
): ParsedExpression {
  const parser = new ExpressionParser(tokens, start, directiveCode);
  const node = parser.parse();
  return { node, index: parser.position };
}

export function evaluateExpression(node: ExprNode, env: Environment): number {
  switch (node.kind) {
    case 'number':
      return node.value;
    case 'variable':
      return env[node.name];
    case 'unary': {
      const value = evaluateExpression(node.operand, env);
      return node.operator === '-' ? -value : value;
    }
    case 'binary':
      return evaluateBinaryChain(node, env);
    case 'call':
      return applyFunction(
        node.name,
        node.args.map((arg) => evaluateExpression(arg, env)),
      );
  }
}

class ExpressionParser {
  position: number;

  private depth = 0;

  constructor(
    private readonly tokens: readonly Token[],
    start: number,
    private readonly directiveCode: string,
  ) {
    this.position = start;
  }

  private enter(span: Span): void {
    this.depth++;
    if (this.depth > MAX_EXPRESSION_DEPTH) {
      fail('EXPR-E007', 'Expression nesting depth exceeded (limit 256)', span);
    }
  }

  private leave(): void {
    this.depth--;
  }

  parse(): ExprNode {
    return this.parseAdditive();
  }

  private peek(): Token {
    const token = this.tokens[this.position];
    if (token !== undefined) return token;
    const last = this.tokens[this.tokens.length - 1];
    if (last !== undefined) return last;
    fail('EXPR-E001', 'Unexpected end of expression', emptySpan());
  }

  private advance(): Token {
    const token = this.peek();
    if (token.kind !== 'eof') this.position++;
    return token;
  }

  private atPunctuation(text: string): boolean {
    const token = this.peek();
    return token.kind === 'punctuation' && token.text === text;
  }

  private consumePunctuation(text: string): Token | null {
    if (this.atPunctuation(text)) return this.advance();
    return null;
  }

  private expectPunctuation(text: string): Token {
    if (this.atPunctuation(text)) return this.advance();
    fail('EXPR-E001', `Expected "${text}"`, this.peek().span);
  }

  private parseAdditive(): ExprNode {
    let left = this.parseMultiplicative();
    for (;;) {
      const token = this.peek();
      if (token.kind !== 'punctuation' || (token.text !== '+' && token.text !== '-')) {
        return left;
      }
      this.advance();
      const right = this.parseMultiplicative();
      left = {
        kind: 'binary',
        operator: token.text as BinaryOperator,
        left,
        right,
        span: makeSpan(left.span, right.span),
      };
    }
  }

  private parseMultiplicative(): ExprNode {
    let left = this.parseUnary();
    for (;;) {
      const token = this.peek();
      if (
        token.kind !== 'punctuation' ||
        (token.text !== '*' && token.text !== '/' && token.text !== '%')
      ) {
        return left;
      }
      this.advance();
      const right = this.parseUnary();
      left = {
        kind: 'binary',
        operator: token.text as BinaryOperator,
        left,
        right,
        span: makeSpan(left.span, right.span),
      };
    }
  }

  private parseUnary(): ExprNode {
    const token = this.peek();
    if (token.kind === 'punctuation' && (token.text === '+' || token.text === '-')) {
      this.advance();
      this.enter(token.span);
      const operand = this.parseUnary();
      this.leave();
      return {
        kind: 'unary',
        operator: token.text as UnaryOperator,
        operand,
        span: makeSpan(token.span, operand.span),
      };
    }
    return this.parsePower();
  }

  private parsePower(): ExprNode {
    const left = this.parsePrimary();
    if (this.atPunctuation('^')) {
      const operator = this.advance();
      this.enter(operator.span);
      const right = this.parseUnary();
      this.leave();
      return {
        kind: 'binary',
        operator: '^',
        left,
        right,
        span: makeSpan(left.span, right.span),
      };
    }
    return left;
  }

  private parsePrimary(): ExprNode {
    const token = this.peek();
    if (token.kind === 'directive') {
      fail(this.directiveCode, 'Preprocessor directives are deferred', token.span);
    }
    if (token.kind === 'number') {
      this.advance();
      return { kind: 'number', value: numericValue(token), span: token.span };
    }
    if (token.kind === 'identifier') {
      this.advance();
      if (this.atPunctuation('(')) return this.parseCall(token);
      if (VARIABLES.has(token.text)) {
        return {
          kind: 'variable',
          name: token.text as VariableName,
          span: token.span,
        };
      }
      fail('EXPR-E002', `Unknown identifier "${token.text}"`, token.span);
    }
    if (token.kind === 'punctuation' && token.text === '(') {
      const open = this.advance();
      this.enter(open.span);
      const inner = this.parseAdditive();
      this.expectPunctuation(')');
      this.leave();
      return inner;
    }
    fail('EXPR-E001', `Unexpected token "${token.text}"`, token.span);
  }

  private parseCall(nameToken: Token): ExprNode {
    const arity = FUNCTION_ARITY[nameToken.text];
    if (arity === undefined) {
      fail('EXPR-E002', `Unknown function "${nameToken.text}"`, nameToken.span);
    }
    this.expectPunctuation('(');
    this.enter(nameToken.span);
    const args: ExprNode[] = [];
    if (!this.atPunctuation(')')) {
      args.push(this.parseAdditive());
      while (this.consumePunctuation(',') !== null) {
        args.push(this.parseAdditive());
      }
    }
    const close = this.expectPunctuation(')');
    this.leave();
    if (args.length !== arity) {
      fail(
        'EXPR-E003',
        `Function "${nameToken.text}" expects ${arity} argument(s)`,
        makeSpan(nameToken.span, close.span),
      );
    }
    return {
      kind: 'call',
      name: nameToken.text,
      args,
      span: makeSpan(nameToken.span, close.span),
    };
  }
}

function evaluateBinaryChain(node: BinaryExpression, env: Environment): number {
  const stack: BinaryExpression[] = [];
  let current: ExprNode = node;
  while (current.kind === 'binary') {
    stack.push(current);
    current = current.left;
  }

  let value = evaluateExpression(current, env);
  for (;;) {
    const binary = stack.pop();
    if (binary === undefined) return value;
    const right = evaluateExpression(binary.right, env);
    value = applyBinaryOperator(binary.operator, value, right);
  }
}

function applyBinaryOperator(operator: BinaryOperator, left: number, right: number): number {
  switch (operator) {
    case '+':
      return left + right;
    case '-':
      return left - right;
    case '*':
      return left * right;
    case '/':
      return left / right;
    case '%':
      return left % right;
    case '^':
      return left ** right;
    default:
      return Number.NaN;
  }
}

function applyFunction(name: string, args: readonly number[]): number {
  const a = args[0] ?? Number.NaN;
  const b = args[1] ?? Number.NaN;
  switch (name) {
    case 'sin':
      return Math.sin(a);
    case 'cos':
      return Math.cos(a);
    case 'tan':
      return Math.tan(a);
    case 'asin':
      return Math.asin(a);
    case 'acos':
      return Math.acos(a);
    case 'atan':
      return Math.atan(a);
    case 'atan2':
      return Math.atan2(a, b);
    case 'exp':
      return Math.exp(a);
    case 'log':
      return Math.log(a);
    case 'sqrt':
      return Math.sqrt(a);
    case 'abs':
      return Math.abs(a);
    case 'pow':
      return a ** b;
    case 'min':
      return Math.min(a, b);
    case 'max':
      return Math.max(a, b);
    case 'floor':
      return Math.floor(a);
    case 'ceil':
      return Math.ceil(a);
    default:
      return Number.NaN;
  }
}

function numericValue(token: Token): number {
  if (typeof token.value !== 'number') {
    fail('EXPR-E001', 'Expected a number', token.span);
  }
  return token.value;
}

function toExpressionDiagnostic(diagnostic: Diagnostic): ExprDiagnostic {
  return {
    code: diagnostic.code === 'LANG-E012' ? 'EXPR-E004' : 'EXPR-E001',
    message: diagnostic.message,
    span: diagnostic.span,
  };
}

function emptySpan(): Span {
  return { start: 0, end: 0, line: 1, column: 1 };
}
