import type {
  AxisName,
  Command,
  Directive,
  DirectiveValue,
  Import,
  IsoProperty,
  Isosurface,
  Param,
  ParamAssignment,
  ParamLiteral,
  Preset,
  Program,
  Rule,
  Selector,
  Shape,
  ShapeItem,
  TopLevel,
  Transform,
} from './ast.js';
import type { Diagnostic } from './diagnostics.js';
import { ParseFailure, fail } from './diagnostics.js';
import { parseExpressionTokens } from './expression.js';
import { lex } from './lexer.js';
import { type Span, type Token, makeSpan } from './token.js';
import { ANGLE_UNITS, DEFAULT_ANGLE_MODE, isAngleUnit, toRadians } from './units.js';

export type ParseResult =
  | { readonly ok: true; readonly ast: Program; readonly diagnostics: readonly [] }
  | {
      readonly ok: false;
      readonly ast: null;
      readonly diagnostics: readonly Diagnostic[];
    };

const V1_COMMANDS: ReadonlySet<string> = new Set([
  'VERTEX',
  'LINETO',
  'SLINETO',
  'BLENDTO',
  'MOVETO',
  'ALINETO',
  'AMOVETO',
  'FRAME',
  'NEWLINE',
  'PUSH',
  'POP',
  'RESET',
  'HASH',
  'FACENORMALS',
  'WORLDTRANSFORM',
  'SQRDIR',
  'DEBUG',
]);

const V1_TRANSFORM_KEYS: ReadonlySet<string> = new Set([
  'x',
  'y',
  'z',
  'rx',
  'ry',
  'rz',
  's',
  'R',
  'G',
  'B',
  'A',
  'u',
  'v',
  'H',
  'L',
]);

const ROTATION_KEYS: ReadonlySet<string> = new Set(['rx', 'ry', 'rz']);

const V1_SELECTOR_STRATEGIES: ReadonlySet<string> = new Set([
  'sequential',
  'weight',
  'depth',
  'hash',
  'autohash',
]);

type DirectiveValueKind = 'number' | 'identifier';

interface DirectiveSpec {
  readonly kind: DirectiveValueKind;
  readonly min: number;
  readonly max: number;
  readonly allowed?: ReadonlySet<string>;
  readonly integer?: boolean;
  readonly positive?: boolean;
}

const DIRECTIVE_SPECS: ReadonlyMap<string, DirectiveSpec> = new Map([
  ['angle', { kind: 'identifier', min: 1, max: 1, allowed: ANGLE_UNITS }],
  ['background', { kind: 'number', min: 3, max: 4 }],
  ['camerarule', { kind: 'identifier', min: 1, max: 1 }],
  ['cellsize', { kind: 'number', min: 1, max: 1, positive: true }],
  ['center', { kind: 'number', min: 0, max: 0 }],
  ['duration', { kind: 'number', min: 1, max: 1 }],
  ['evalmode', { kind: 'identifier', min: 1, max: 1, allowed: new Set(['bfs', 'dfs']) }],
  ['hashsize', { kind: 'number', min: 1, max: 1, integer: true }],
  ['linerule', { kind: 'identifier', min: 1, max: 1 }],
  ['minsize', { kind: 'number', min: 1, max: 1 }],
  ['normal', { kind: 'number', min: 3, max: 3 }],
  ['startshape', { kind: 'identifier', min: 1, max: 1 }],
  [
    'wrapmode',
    { kind: 'identifier', min: 1, max: 1, allowed: new Set(['none', 'repeat', 'clamp']) },
  ],
]);

const V1_DIRECTIVES: ReadonlySet<string> = new Set([...DIRECTIVE_SPECS.keys(), 'uniform']);

const MAX_NESTING = 256;

export function parse(source: string): ParseResult {
  const { tokens, diagnostics } = lex(source);
  if (diagnostics.length > 0) {
    return { ok: false, ast: null, diagnostics };
  }

  const parser = new Parser(tokens, source.length);
  try {
    return { ok: true, ast: parser.parseProgram(), diagnostics: [] };
  } catch (error) {
    if (error instanceof ParseFailure) {
      return { ok: false, ast: null, diagnostics: [error.diagnostic] };
    }
    throw error;
  }
}

class Parser {
  private index = 0;
  private angleMode = DEFAULT_ANGLE_MODE;
  private depth = 0;
  private readonly selectorNames = new Set<string>();
  private readonly isosurfaceNames = new Set<string>();

  constructor(
    private readonly tokens: readonly Token[],
    private readonly sourceLength: number,
  ) {}

  parseProgram(): Program {
    const statements: TopLevel[] = [];
    const startSpan = this.peek().span;

    while (!this.atEnd()) {
      const token = this.peek();
      if (token.kind === 'directive') {
        fail('LANG-E006', 'Preprocessor directives are deferred', token.span);
      }
      if (token.kind !== 'identifier') {
        fail('LANG-E009', `Unexpected token "${token.text}"`, token.span);
      }

      switch (token.text) {
        case 'rule':
          statements.push(this.parseRule());
          break;
        case 'selector':
          statements.push(this.parseSelector());
          break;
        case 'isosurface':
          statements.push(this.parseIsosurface());
          break;
        case 'import':
          statements.push(this.parseImport());
          break;
        case 'param':
          statements.push(this.parseParam());
          break;
        case 'preset':
          statements.push(this.parsePreset());
          break;
        default:
          if (V1_DIRECTIVES.has(token.text)) {
            statements.push(this.parseDirective());
          } else {
            fail('LANG-E009', `Unknown or deferred construct "${token.text}"`, token.span);
          }
      }
    }

    const last = statements[statements.length - 1];
    const span: Span =
      last === undefined
        ? { start: 0, end: this.sourceLength, line: 1, column: 1 }
        : {
            start: startSpan.start,
            end: last.span.end,
            line: startSpan.line,
            column: startSpan.column,
          };

    return { kind: 'program', statements, span };
  }

  private parseImport(): Import {
    const start = this.advance();
    const token = this.peek();
    if (token.kind === 'directive') {
      fail('LANG-E006', 'Preprocessor directives are deferred', token.span);
    }
    if (token.kind !== 'string') {
      fail('LANG-E014', 'Expected a module spec string', token.span);
    }
    if (token.span.line !== start.span.line) {
      fail('LANG-E014', 'Import declarations must be on one line', token.span);
    }
    this.advance();
    this.assertLineEnd(token.span, 'LANG-E014');
    return {
      kind: 'import',
      spec: String(token.value ?? token.text),
      span: makeSpan(start.span, token.span),
    };
  }

  private parseParam(): Param {
    const start = this.advance();
    const typeToken = this.expectIdentifier();
    const nameToken = this.expectIdentifier();
    this.expectPunctuation('=');
    const defaultValue = this.parseLiteral();
    if (defaultValue.span.line !== start.span.line) {
      fail('LANG-E014', 'Parameter declarations must be on one line', defaultValue.span);
    }
    let min: number | null = null;
    let max: number | null = null;
    let items: readonly string[] | null = null;
    let end = defaultValue.span;

    if (this.peek().span.line === start.span.line && this.isPunctuation('[')) {
      this.advance();
      const lower = this.parseSignedNumber();
      this.expectPunctuation(',');
      const upper = this.parseSignedNumber();
      const close = this.expectPunctuation(']');
      min = lower.value;
      max = upper.value;
      end = close.span;
    }

    if (this.peek().span.line === start.span.line && this.isPunctuation('{')) {
      this.advance();
      const list: string[] = [];
      if (!this.isPunctuation('}')) {
        for (;;) {
          list.push(this.expectIdentifier().text);
          if (!this.isPunctuation(',')) break;
          this.advance();
          if (this.isPunctuation('}')) {
            fail('LANG-E014', 'Trailing comma in parameter item list', this.peek().span);
          }
        }
      }
      const close = this.expectPunctuation('}');
      items = list;
      end = close.span;
    }

    if (end.line !== start.span.line) {
      fail('LANG-E014', 'Parameter declarations must be on one line', end);
    }
    this.assertLineEnd(end, 'LANG-E014');
    return {
      kind: 'param',
      name: nameToken.text,
      paramType: typeToken.text,
      defaultValue,
      min,
      max,
      items,
      span: makeSpan(start.span, end),
    };
  }

  private parsePreset(): Preset {
    const start = this.advance();
    const nameToken = this.expectIdentifier();
    this.expectPunctuation('{');
    const assignments: ParamAssignment[] = [];
    while (!this.isPunctuation('}')) {
      if (this.atEnd()) {
        fail('LANG-E001', 'Unterminated preset block', this.peek().span);
      }
      const assignmentStart = this.peek();
      const target = this.expectIdentifier();
      this.expectPunctuation('=');
      const value = this.parseLiteral();
      assignments.push({
        name: target.text,
        value,
        span: makeSpan(assignmentStart.span, value.span),
      });
      if (this.isPunctuation(',')) {
        this.advance();
        continue;
      }
      if (!this.isPunctuation('}')) {
        fail('LANG-E014', 'Expected "," or "}" after a preset assignment', this.peek().span);
      }
    }
    const close = this.advance();
    return {
      kind: 'preset',
      name: nameToken.text,
      assignments,
      span: makeSpan(start.span, close.span),
    };
  }

  private parseLiteral(): ParamLiteral {
    const token = this.peek();
    if (token.kind === 'directive') {
      fail('LANG-E006', 'Preprocessor directives are deferred', token.span);
    }
    if (token.kind === 'string') {
      fail('LANG-E009', 'Strings in grammar positions are deferred', token.span);
    }
    if (token.kind === 'number') {
      const number = this.parseSignedNumber();
      return { kind: 'number', value: number.value, span: number.span };
    }
    if (token.kind === 'punctuation' && (token.text === '+' || token.text === '-')) {
      const number = this.parseSignedNumber();
      return { kind: 'number', value: number.value, span: number.span };
    }
    if (token.kind === 'identifier') {
      this.advance();
      if (token.text === 'true' || token.text === 'false') {
        return { kind: 'boolean', value: token.text === 'true', span: token.span };
      }
      return { kind: 'identifier', value: token.text, span: token.span };
    }
    fail('LANG-E013', 'Expected a parameter literal', token.span);
  }

  private parseNumericValue():
    | { readonly kind: 'number'; readonly value: number; readonly span: Span }
    | { readonly kind: 'param'; readonly name: string; readonly span: Span } {
    let sign = 1;
    let startSpan = this.peek().span;
    if (this.isPunctuation('+') || this.isPunctuation('-')) {
      const signToken = this.advance();
      if (signToken.text === '-') sign = -1;
      startSpan = signToken.span;
    }
    if (this.isParamRefStart(this.peek())) {
      if (sign !== 1 || this.peek().span.start !== startSpan.start) {
        fail('LANG-E014', 'Parameter references may not be signed', this.peek().span);
      }
      this.advance();
      const nameToken = this.expectIdentifier();
      return {
        kind: 'param',
        name: nameToken.text,
        span: makeSpan(startSpan, nameToken.span),
      };
    }
    const token = this.peek();
    if (token.kind === 'directive') {
      fail('LANG-E006', 'Preprocessor directives are deferred', token.span);
    }
    if (token.kind === 'string') {
      fail('LANG-E009', 'Strings in grammar positions are deferred', token.span);
    }
    if (token.kind !== 'number') {
      fail('LANG-E014', 'Expected a number', token.span);
    }
    this.advance();
    return {
      kind: 'number',
      value: sign * numericValue(token),
      span: makeSpan(startSpan, token.span),
    };
  }

  private isParamRefStart(token: Token | undefined): boolean {
    return token !== undefined && token.kind === 'punctuation' && token.text === '$';
  }

  private parseRule(): Rule {
    const start = this.advance();
    const nameToken = this.expectIdentifier();
    if (V1_COMMANDS.has(nameToken.text.toUpperCase())) {
      fail(
        'LANG-E015',
        `Rule name "${nameToken.text}" collides with a built-in drawable`,
        nameToken.span,
      );
    }
    if (this.isPunctuation(':') || this.isPunctuation('*')) {
      fail('LANG-E009', 'Rule iterator clauses are deferred', this.peek().span);
    }

    let weight = 1;
    let weightParam: string | undefined;
    const weightToken = this.peek();
    if (weightToken.kind === 'number') {
      weight = this.parseSignedNumber().value;
    } else if (
      weightToken.kind === 'punctuation' &&
      (weightToken.text === '+' || weightToken.text === '-')
    ) {
      const after = this.peekAhead(1);
      if (after?.kind === 'directive') {
        fail('LANG-E006', 'Preprocessor directives are deferred', after.span);
      }
      if (after?.kind === 'string') {
        fail('LANG-E009', 'Strings in grammar positions are deferred', after.span);
      }
      if (after?.kind === 'number') weight = this.parseSignedNumber().value;
    } else if (this.isParamRefStart(weightToken)) {
      const parsed = this.parseNumericValue();
      if (parsed.kind === 'param') weightParam = parsed.name;
    }

    const body = this.parseShape();
    return {
      kind: 'rule',
      name: nameToken.text,
      weight,
      ...(weightParam === undefined ? {} : { weightParam }),
      body,
      span: makeSpan(start.span, body.span),
    };
  }

  private parseShape(): Shape {
    const open = this.expectPunctuation('{');
    this.depth++;
    if (this.depth > MAX_NESTING) {
      fail('LANG-E005', 'Nesting depth exceeded (limit 256)', open.span);
    }

    const items: ShapeItem[] = [];
    while (!this.isPunctuation('}')) {
      const token = this.peek();
      if (token.kind === 'eof') {
        fail('LANG-E001', 'Unterminated block', token.span);
      }
      if (token.kind === 'directive') {
        fail('LANG-E006', 'Preprocessor directives are deferred', token.span);
      }
      if (token.kind === 'number') {
        fail('LANG-E009', 'Deferred repeat expression', token.span);
      }
      if (token.kind !== 'identifier') {
        fail('LANG-E009', `Unexpected token "${token.text}"`, token.span);
      }
      if (V1_TRANSFORM_KEYS.has(token.text)) {
        items.push(this.parseTransform());
        continue;
      }
      if (this.isosurfaceNames.has(token.text)) {
        items.push(this.parseCommand(true));
        continue;
      }
      if (V1_COMMANDS.has(token.text.toUpperCase())) {
        items.push(this.parseCommand(false));
        continue;
      }
      items.push(this.parseCommand(true));
    }

    const close = this.advance();
    this.depth--;
    return { kind: 'shape', items, span: makeSpan(open.span, close.span) };
  }

  private parseTransform(): Transform {
    const keyToken = this.advance();
    const key = keyToken.text;
    const numeric = this.parseNumericValue();
    let unit: string | null = null;
    let end = numeric.span;

    if (ROTATION_KEYS.has(key)) {
      const next = this.peek();
      if (next.kind === 'identifier') {
        const unitWins =
          isAngleUnit(next.text) &&
          (!V1_TRANSFORM_KEYS.has(next.text) || this.peekAhead(1)?.kind !== 'number');
        if (unitWins) {
          this.advance();
          unit = next.text;
          end = next.span;
        }
      }
      if (numeric.kind === 'param') {
        return {
          kind: 'transform',
          key,
          value: 0,
          param: numeric.name,
          paramAngleMode: this.angleMode,
          unit,
          span: makeSpan(keyToken.span, end),
        };
      }
      return {
        kind: 'transform',
        key,
        value: toRadians(numeric.value, unit, this.angleMode),
        unit,
        span: makeSpan(keyToken.span, end),
      };
    }

    const next = this.peek();
    if (next.kind === 'identifier' && !V1_TRANSFORM_KEYS.has(next.text) && isAngleUnit(next.text)) {
      fail('LANG-E009', `Unit "${next.text}" is only valid on a rotation transform`, next.span);
    }

    if (numeric.kind === 'param') {
      return {
        kind: 'transform',
        key,
        value: 0,
        param: numeric.name,
        paramAngleMode: this.angleMode,
        unit: null,
        span: makeSpan(keyToken.span, numeric.span),
      };
    }

    return {
      kind: 'transform',
      key,
      value: numeric.value,
      unit: null,
      span: makeSpan(keyToken.span, numeric.span),
    };
  }

  private parseCommand(preserveName: boolean): Command {
    const nameToken = this.advance();
    const name = preserveName ? nameToken.text : nameToken.text.toUpperCase();
    if (!preserveName && !V1_COMMANDS.has(name)) {
      fail('LANG-E009', `Unknown command "${nameToken.text}"`, nameToken.span);
    }

    let body: Shape | null = null;
    let end = nameToken.span;
    if (this.isPunctuation('{')) {
      body = this.parseShape();
      end = body.span;
    }
    return {
      kind: 'command',
      name,
      body,
      span: makeSpan(nameToken.span, end),
    };
  }

  private parseSelector(): Selector {
    const start = this.advance();
    const nameToken = this.expectIdentifier();
    if (this.selectorNames.has(nameToken.text)) {
      fail('LANG-E011', `Duplicate selector "${nameToken.text}"`, nameToken.span);
    }
    this.selectorNames.add(nameToken.text);

    const strategyToken = this.expectIdentifier();
    if (!V1_SELECTOR_STRATEGIES.has(strategyToken.text)) {
      fail(
        'LANG-E009',
        `Unknown or deferred selector strategy "${strategyToken.text}"`,
        strategyToken.span,
      );
    }

    let arg: string | null = null;
    let end = strategyToken.span;
    if (strategyToken.text === 'weight') {
      const next = this.peek();
      if (next.kind === 'identifier' && next.span.line === strategyToken.span.line) {
        this.advance();
        arg = next.text;
        end = next.span;
      }
    }
    this.assertLineEnd(end, 'LANG-E014');

    return {
      kind: 'selector',
      name: nameToken.text,
      strategy: strategyToken.text,
      arg,
      span: makeSpan(start.span, end),
    };
  }

  private parseIsosurface(): Isosurface {
    const start = this.advance();
    const nameToken = this.expectIdentifier();
    this.isosurfaceNames.add(nameToken.text);
    this.expectPunctuation('{');
    this.depth++;
    if (this.depth > MAX_NESTING) {
      fail('LANG-E005', 'Nesting depth exceeded (limit 256)', start.span);
    }

    const properties: IsoProperty[] = [];
    while (!this.isPunctuation('}')) {
      if (this.atEnd()) {
        fail('LANG-E001', 'Unterminated isosurface block', this.peek().span);
      }
      const key = this.peek();
      if (key.kind === 'directive') {
        fail('LANG-E006', 'Preprocessor directives are deferred', key.span);
      }
      if (key.kind === 'string') {
        fail('LANG-E009', 'Strings in grammar positions are deferred', key.span);
      }
      if (key.kind !== 'identifier') {
        fail('LANG-E009', `Unexpected token "${key.text}" in isosurface`, key.span);
      }
      this.advance();

      if (key.text === 'x' || key.text === 'y' || key.text === 'z' || key.text === 'xyz') {
        const min = this.parsePropertyNumber(key.text);
        const max = this.parsePropertyNumber(key.text);
        const resolution = this.parsePropertyNumber(key.text);
        if (!Number.isInteger(resolution.value)) {
          fail('LANG-E013', 'Isosurface resolution must be an integer', resolution.span);
        }
        properties.push({
          kind: 'axis-range',
          axis: key.text as AxisName,
          min: min.value,
          max: max.value,
          resolution: resolution.value,
          span: makeSpan(key.span, resolution.span),
        });
      } else if (key.text === 'function') {
        this.expectPunctuation('{');
        const expression = parseExpressionTokens(this.tokens, this.index);
        this.index = expression.index;
        const close = this.expectPunctuation('}');
        properties.push({
          kind: 'function',
          expression: expression.node,
          span: makeSpan(key.span, close.span),
        });
      } else {
        fail('LANG-E009', `Unknown isosurface property "${key.text}"`, key.span);
      }
    }

    const close = this.advance();
    this.depth--;
    return {
      kind: 'isosurface',
      name: nameToken.text,
      properties,
      span: makeSpan(start.span, close.span),
    };
  }

  private parseDirective(): Directive {
    const start = this.advance();
    const name = start.text;
    if (name === 'uniform') return this.parseUniformDirective(start);

    const spec = DIRECTIVE_SPECS.get(name);
    if (spec === undefined) {
      fail('LANG-E009', `Unknown directive "${name}"`, start.span);
    }

    const values: DirectiveValue[] = [];
    while (
      values.length < spec.max &&
      !this.atEnd() &&
      this.peek().span.line === start.span.line &&
      this.isDirectiveValueStart(this.peek())
    ) {
      values.push(this.parseDirectiveValue());
    }

    if (values.length < spec.min) {
      fail(
        'LANG-E013',
        `Directive "${name}" expects ${spec.min}..${spec.max} value(s)`,
        start.span,
      );
    }

    this.validateDirectiveValues(name, spec, values);
    const last = values.at(-1);
    this.assertLineEnd(last?.span ?? start.span);

    if (name === 'angle' && last !== undefined && last.kind === 'identifier') {
      this.angleMode = last.value;
    }

    return {
      kind: 'directive',
      name,
      values,
      span: makeSpan(start.span, last?.span ?? start.span),
    };
  }

  private parseUniformDirective(start: Token): Directive {
    const first = this.parseDirectiveValue();
    if (first.kind !== 'identifier' && first.kind !== 'arrayref') {
      fail('LANG-E013', 'Uniform expects a name followed by 1..4 numbers', first.span);
    }

    const values: DirectiveValue[] = [first];
    let numbers = 0;
    while (!this.atEnd() && this.peek().span.line === start.span.line && numbers < 4) {
      const token = this.peek();
      if (token.kind === 'directive') {
        fail('LANG-E006', 'Preprocessor directives are deferred', token.span);
      }
      if (token.kind === 'string') {
        fail('LANG-E009', 'Strings in grammar positions are deferred', token.span);
      }
      if (token.kind === 'identifier') {
        fail('LANG-E009', 'Uniform rule/property reference form is deferred', token.span);
      }
      if (token.kind === 'punctuation' && (token.text === '+' || token.text === '-')) {
        const after = this.peekAhead(1);
        if (after?.kind === 'directive') {
          fail('LANG-E006', 'Preprocessor directives are deferred', after.span);
        }
        if (after?.kind === 'string') {
          fail('LANG-E009', 'Strings in grammar positions are deferred', after.span);
        }
        if (after?.kind !== 'number' && !this.isParamRefStart(after)) {
          fail('LANG-E013', 'Uniform expects a number', token.span);
        }
        values.push(this.parseDirectiveValue());
        numbers++;
        continue;
      }
      if (this.isParamRefStart(token)) {
        values.push(this.parseDirectiveValue());
        numbers++;
        continue;
      }
      if (token.kind !== 'number') break;
      values.push(this.parseDirectiveValue());
      numbers++;
    }
    if (numbers < 1) {
      fail('LANG-E013', 'Uniform expects 1..4 numbers', start.span);
    }

    const last = values.at(-1);
    this.assertLineEnd(last?.span ?? start.span);
    return {
      kind: 'directive',
      name: 'uniform',
      values,
      span: makeSpan(start.span, last?.span ?? start.span),
    };
  }

  private parseDirectiveValue(): DirectiveValue {
    const token = this.peek();
    if (token.kind === 'directive') {
      fail('LANG-E006', 'Preprocessor directives are deferred', token.span);
    }
    if (token.kind === 'string') {
      fail('LANG-E009', 'Strings in grammar positions are deferred', token.span);
    }
    if (this.isParamRefStart(token)) {
      this.advance();
      const nameToken = this.expectIdentifier();
      return {
        kind: 'paramref',
        name: nameToken.text,
        span: makeSpan(token.span, nameToken.span),
      };
    }
    if (token.kind === 'number') {
      this.advance();
      return { kind: 'number', value: numericValue(token), span: token.span };
    }

    if (token.kind === 'punctuation' && (token.text === '+' || token.text === '-')) {
      const signToken = this.advance();
      const numberToken = this.peek();
      if (numberToken.kind === 'directive') {
        fail('LANG-E006', 'Preprocessor directives are deferred', numberToken.span);
      }
      if (numberToken.kind === 'string') {
        fail('LANG-E009', 'Strings in grammar positions are deferred', numberToken.span);
      }
      if (this.isParamRefStart(numberToken)) {
        fail('LANG-E014', 'Parameter references may not be signed', numberToken.span);
      }
      if (numberToken.kind !== 'number') {
        fail('LANG-E013', 'Expected a number', numberToken.span);
      }
      this.advance();
      const sign = signToken.text === '-' ? -1 : 1;
      return {
        kind: 'number',
        value: sign * numericValue(numberToken),
        span: makeSpan(signToken.span, numberToken.span),
      };
    }

    if (token.kind === 'identifier') {
      const nameToken = this.advance();
      if (this.isPunctuation('[')) {
        this.advance();
        const indexToken = this.peek();
        if (indexToken.kind === 'directive') {
          fail('LANG-E006', 'Preprocessor directives are deferred', indexToken.span);
        }
        if (indexToken.kind === 'string') {
          fail('LANG-E009', 'Strings in grammar positions are deferred', indexToken.span);
        }
        if (
          indexToken.kind === 'punctuation' &&
          (indexToken.text === '+' || indexToken.text === '-')
        ) {
          const after = this.peekAhead(1);
          if (after?.kind === 'directive') {
            fail('LANG-E006', 'Preprocessor directives are deferred', after.span);
          }
          if (after?.kind === 'string') {
            fail('LANG-E009', 'Strings in grammar positions are deferred', after.span);
          }
          fail('LANG-E010', 'Invalid array index', indexToken.span);
        }
        if (
          indexToken.kind !== 'number' ||
          !Number.isInteger(numericValue(indexToken)) ||
          numericValue(indexToken) < 0
        ) {
          fail('LANG-E010', 'Invalid array index', indexToken.span);
        }
        this.advance();
        const close = this.expectPunctuation(']');
        return {
          kind: 'arrayref',
          name: nameToken.text,
          index: numericValue(indexToken),
          span: makeSpan(nameToken.span, close.span),
        };
      }
      return {
        kind: 'identifier',
        value: nameToken.text,
        span: nameToken.span,
      };
    }

    fail('LANG-E013', 'Expected a directive value', token.span);
  }

  private validateDirectiveValues(
    name: string,
    spec: DirectiveSpec,
    values: readonly DirectiveValue[],
  ): void {
    for (const value of values) {
      if (spec.kind === 'number') {
        if (value.kind === 'paramref') continue;
        if (value.kind !== 'number') {
          fail('LANG-E013', `Directive "${name}" expects numbers`, value.span);
        }
        if (spec.integer === true && !Number.isInteger(value.value)) {
          fail('LANG-E013', `Directive "${name}" expects an integer`, value.span);
        }
        if (spec.positive === true && value.value <= 0) {
          fail('LANG-E013', `Directive "${name}" expects a positive number`, value.span);
        }
      } else {
        if (value.kind !== 'identifier') {
          fail('LANG-E013', `Directive "${name}" expects identifiers`, value.span);
        }
        if (spec.allowed !== undefined && !spec.allowed.has(value.value)) {
          fail('LANG-E013', `Invalid value "${value.value}" for directive "${name}"`, value.span);
        }
      }
    }
  }

  private parsePropertyNumber(label: string): { readonly value: number; readonly span: Span } {
    const token = this.peek();
    if (token.kind === 'directive') {
      fail('LANG-E006', 'Preprocessor directives are deferred', token.span);
    }
    if (token.kind === 'string') {
      fail('LANG-E009', 'Strings in grammar positions are deferred', token.span);
    }
    if (token.kind === 'punctuation' && (token.text === '+' || token.text === '-')) {
      const after = this.peekAhead(1);
      if (after?.kind === 'directive') {
        fail('LANG-E006', 'Preprocessor directives are deferred', after.span);
      }
      if (after?.kind === 'string') {
        fail('LANG-E009', 'Strings in grammar positions are deferred', after.span);
      }
    }
    if (!this.isSignedNumberStart(token)) {
      fail('LANG-E013', `Isosurface property "${label}" expects 3 numbers`, token.span);
    }
    return this.parseSignedNumber();
  }

  private parseSignedNumber(): { readonly value: number; readonly span: Span } {
    let sign = 1;
    let startSpan = this.peek().span;
    if (this.isPunctuation('+') || this.isPunctuation('-')) {
      const signToken = this.advance();
      if (signToken.text === '-') sign = -1;
      startSpan = signToken.span;
    }
    const token = this.peek();
    if (token.kind === 'directive') {
      fail('LANG-E006', 'Preprocessor directives are deferred', token.span);
    }
    if (token.kind === 'string') {
      fail('LANG-E009', 'Strings in grammar positions are deferred', token.span);
    }
    if (token.kind !== 'number') {
      fail('LANG-E014', 'Expected a number', token.span);
    }
    this.advance();
    return {
      value: sign * numericValue(token),
      span: makeSpan(startSpan, token.span),
    };
  }

  private isSignedNumberStart(token: Token): boolean {
    if (token.kind === 'number') return true;
    if (token.kind === 'punctuation' && (token.text === '+' || token.text === '-')) {
      const next = this.peekAhead(1);
      return next !== undefined && next.kind === 'number';
    }
    return false;
  }

  private isDirectiveValueStart(token: Token): boolean {
    if (token.kind === 'identifier' || token.kind === 'string' || token.kind === 'directive') {
      return true;
    }
    if (this.isParamRefStart(token)) return true;
    if (token.kind === 'punctuation' && (token.text === '+' || token.text === '-')) {
      const next = this.peekAhead(1);
      return (
        next !== undefined &&
        (next.kind === 'number' ||
          next.kind === 'directive' ||
          next.kind === 'string' ||
          this.isParamRefStart(next))
      );
    }
    return this.isSignedNumberStart(token);
  }

  private peekAhead(offset: number): Token | undefined {
    return this.tokens[this.index + offset];
  }

  private assertLineEnd(lastSpan: Span, code = 'LANG-E013'): void {
    const next = this.peek();
    if (next.kind === 'directive') {
      fail('LANG-E006', 'Preprocessor directives are deferred', next.span);
    }
    if (next.kind === 'string') {
      fail('LANG-E009', 'Strings in grammar positions are deferred', next.span);
    }
    if (next.kind === 'punctuation' && (next.text === '+' || next.text === '-')) {
      const after = this.peekAhead(1);
      if (after?.kind === 'directive') {
        fail('LANG-E006', 'Preprocessor directives are deferred', after.span);
      }
      if (after?.kind === 'string') {
        fail('LANG-E009', 'Strings in grammar positions are deferred', after.span);
      }
    }
    if (next.kind !== 'eof' && next.span.line === lastSpan.line) {
      fail(code, `Unexpected token "${next.text}" on the same line`, next.span);
    }
  }

  private peek(): Token {
    const token = this.tokens[this.index];
    if (token !== undefined) return token;
    const last = this.tokens[this.tokens.length - 1];
    if (last !== undefined) return last;
    fail('LANG-E014', 'Unexpected end of input', {
      start: 0,
      end: 0,
      line: 1,
      column: 1,
    });
  }

  private advance(): Token {
    const token = this.peek();
    if (token.kind !== 'eof') this.index++;
    return token;
  }

  private atEnd(): boolean {
    return this.peek().kind === 'eof';
  }

  private isPunctuation(text: string): boolean {
    const token = this.peek();
    return token.kind === 'punctuation' && token.text === text;
  }

  private expectPunctuation(text: string): Token {
    if (this.isPunctuation(text)) return this.advance();
    const token = this.peek();
    if (token.kind === 'directive') {
      fail('LANG-E006', 'Preprocessor directives are deferred', token.span);
    }
    if (token.kind === 'string') {
      fail('LANG-E009', 'Strings in grammar positions are deferred', token.span);
    }
    fail('LANG-E014', `Expected "${text}"`, token.span);
  }

  private expectIdentifier(): Token {
    const token = this.peek();
    if (token.kind === 'identifier') return this.advance();
    if (token.kind === 'directive') {
      fail('LANG-E006', 'Preprocessor directives are deferred', token.span);
    }
    if (token.kind === 'string') {
      fail('LANG-E009', 'Strings in grammar positions are deferred', token.span);
    }
    fail('LANG-E014', 'Expected an identifier', token.span);
  }
}

function numericValue(token: Token): number {
  if (typeof token.value !== 'number') {
    fail('LANG-E014', 'Expected a number', token.span);
  }
  return token.value;
}
