import { validBezierSegments } from '../ir/bezier.js';
import { validIntervals } from '../ir/intervals.js';
import {
  MAX_PROFILE_DEPTH,
  PROFILE_OPERATORS,
  type ProfileOperator,
  type SurfaceProjection,
  TRACK_COMPONENTS,
  type TrackComponent,
} from '../ir/types.js';
import { MATERIAL_PROPERTIES } from '../materials/index.js';
import type {
  AxisName,
  BooleanCall,
  BooleanExpression,
  BooleanOperand,
  Command,
  Directive,
  DirectiveValue,
  IdentifierLiteral,
  Import,
  IsoProperty,
  Isosurface,
  Material,
  MaterialDeclaration,
  NumberLiteral,
  Param,
  ParamAssignment,
  ParamLiteral,
  ParamReference,
  Preset,
  ProfileExpression,
  Program,
  Repeat,
  Rule,
  RuleIterator,
  Selector,
  Shape,
  ShapeItem,
  SolidExpression,
  TopLevel,
  TrackExpression,
  TrackOperand,
  Transform,
} from './ast.js';
import type { Diagnostic } from './diagnostics.js';
import { ParseFailure, fail } from './diagnostics.js';
import { parseExpressionTokens } from './expression.js';
import { lex } from './lexer.js';
import { MAX_TRACK_LINKS } from './rule-expressions.js';
import { type Span, type Token, makeSpan } from './token.js';
import { ANGLE_UNITS, DEFAULT_ANGLE_MODE, isAngleUnit, toRadians } from './units.js';

export type ParseResult =
  | {
      readonly ok: true;
      readonly ast: Program;
      readonly diagnostics: readonly [];
    }
  | {
      readonly ok: false;
      readonly ast: null;
      readonly diagnostics: readonly Diagnostic[];
    };

const PROFILE_COMMANDS = new Set(['CONTOUR', 'GLYPHS', 'RAILWARP', 'UVRECT', 'BEVEL', 'BEZIERTO']);
export const V1_COMMANDS: ReadonlySet<string> = new Set([
  'BALL',
  'MESH',
  'VERTEX',
  'LINETO',
  'SLINETO',
  'BLENDTO',
  'MOVETO',
  'ALINETO',
  'AMOVETO',
  'LIGHT',
  'CLOSE',
  'CAP',
  ...PROFILE_COMMANDS,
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
  ['cameratarget', { kind: 'identifier', min: 1, max: 1 }],
  ['cellsize', { kind: 'number', min: 1, max: 1, positive: true }],
  ['center', { kind: 'number', min: 0, max: 0 }],
  ['duration', { kind: 'number', min: 1, max: 1 }],
  ['fov', { kind: 'number', min: 1, max: 1 }],
  ['fps', { kind: 'number', min: 1, max: 1, positive: true }],
  ['maxiter', { kind: 'number', min: 1, max: 1, integer: true, positive: true }],
  ['rigidchecks', { kind: 'identifier', min: 1, max: 1, allowed: new Set(['strict', 'relaxed']) }],
  ['evalmode', { kind: 'identifier', min: 1, max: 1, allowed: new Set(['bfs', 'dfs']) }],
  ['hashsize', { kind: 'number', min: 1, max: 1, integer: true }],
  ['linerule', { kind: 'identifier', min: 1, max: 1 }],
  ['lightrule', { kind: 'identifier', min: 1, max: 1 }],
  ['minsize', { kind: 'number', min: 1, max: 1 }],
  ['normal', { kind: 'number', min: 3, max: 3 }],
  ['startshape', { kind: 'identifier', min: 1, max: 1 }],
  [
    'wrapmode',
    {
      kind: 'identifier',
      min: 1,
      max: 1,
      allowed: new Set(['none', 'repeat', 'clamp']),
    },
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
  private readonly contourRuleNames = new Set<string>();
  private lightRuleSeen = false;
  private cameraTargetSeen = false;

  constructor(
    private readonly tokens: readonly Token[],
    private readonly sourceLength: number,
  ) {
    for (let i = 0; i < tokens.length - 1; i++) {
      const current = tokens[i];
      const next = tokens[i + 1];
      if (
        current?.kind === 'identifier' &&
        current.text === 'rule' &&
        next?.kind === 'identifier' &&
        PROFILE_COMMANDS.has(next.text.toUpperCase())
      )
        this.contourRuleNames.add(next.text);
    }
  }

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
          if (token.text.toUpperCase() === 'MATERIAL') {
            statements.push(this.parseMaterialDeclaration());
          } else if (V1_DIRECTIVES.has(token.text)) {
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
    const next = this.peek();
    let alias: Token | undefined;
    if (next.kind === 'identifier' && next.text === 'as') {
      if (next.span.line !== start.span.line)
        fail('LANG-E014', 'Import aliases must be on the import line', next.span);
      this.advance();
      alias = this.peek();
      if (
        alias.kind !== 'identifier' ||
        alias.span.line !== start.span.line ||
        alias.text.includes('.')
      )
        fail('LANG-E014', 'Expected a simple import alias on the same line', alias.span);
      this.advance();
    }
    const end = alias?.span ?? token.span;
    this.assertLineEnd(end, 'LANG-E014');
    return {
      kind: 'import',
      spec: String(token.value ?? token.text),
      ...(alias && { alias: alias.text }),
      span: makeSpan(start.span, end),
    };
  }

  private parseParam(): Param {
    const start = this.advance();
    const live = this.peek().text === 'live';
    if (live) this.advance();
    const typeToken = this.expectIdentifier();
    const nameToken = this.expectIdentifier();
    if (typeToken.text === 'quaternion') {
      if (nameToken.span.line !== start.span.line)
        fail('LANG-E014', 'Parameter declarations must be on one line', nameToken.span);
      this.assertLineEnd(nameToken.span, 'LANG-E014');
      return {
        kind: 'param',
        ...(live && { live: true }),
        name: nameToken.text,
        paramType: typeToken.text,
        defaultValue: null,
        min: null,
        max: null,
        items: null,
        span: makeSpan(start.span, nameToken.span),
      };
    }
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
      ...(live && { live: true }),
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
        return {
          kind: 'boolean',
          value: token.text === 'true',
          span: token.span,
        };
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

  private parseIntervals(): NumberLiteral | ParamReference {
    this.expectPunctuation(',');
    const intervals = this.parseNumericArgument();
    if (intervals.kind === 'number' && !validIntervals(intervals.value))
      fail(
        'LANG-E013',
        'Resampling requires a positive safe integer interval count',
        intervals.span,
      );
    return intervals;
  }

  private parseRadius(): NumberLiteral | ParamReference | undefined {
    if (!this.isPunctuation(',')) return undefined;
    this.advance();
    const radius = this.parseNumericArgument();
    if (radius.kind === 'number' && (!Number.isFinite(radius.value) || radius.value < 0))
      fail('LANG-E013', 'Connection radius must be finite and nonnegative', radius.span);
    return radius;
  }

  private isSourceCall(kind: 'profile' | 'solid'): boolean {
    return this.peek().text === kind && this.peekAhead(1)?.text === '(';
  }

  private parseSourceCall(): { source: Token; end: Token } {
    this.advance(); // profile or solid
    this.expectPunctuation('(');
    const source = this.expectIdentifier();
    return { source, end: this.expectPunctuation(')') };
  }

  private booleanOperator(): ProfileOperator | undefined {
    if (this.peekAhead(1)?.text !== '(') return undefined;
    return PROFILE_OPERATORS.find((op) => op === this.peek().text);
  }

  private parseBooleanCall(op: ProfileOperator, depth: number): { value: BooleanCall; end: Token } {
    const start = this.advance();
    if (depth > MAX_PROFILE_DEPTH)
      fail('LANG-E014', 'Boolean expression nesting limit exceeded', start.span);
    this.expectPunctuation('(');
    const operands: BooleanOperand[] = [];
    for (;;) {
      const nested = this.booleanOperator();
      if (nested) operands.push(this.parseBooleanCall(nested, depth + 1).value);
      else {
        const solid = this.isSourceCall('solid');
        const inline = solid || this.isSourceCall('profile');
        const token = inline ? this.parseSourceCall().source : this.expectIdentifier();
        operands.push({
          kind: solid ? 'solidSource' : inline ? 'profileSource' : 'profileReference',
          name: token.text,
          span: token.span,
        });
      }
      if (!this.isPunctuation(',')) break;
      this.advance();
    }
    const end = this.expectPunctuation(')');
    if (operands.length < 2) fail('LANG-E014', 'Expected at least two operands', end.span);
    return {
      value: { kind: 'booleanCall', op, operands, span: makeSpan(start.span, end.span) },
      end,
    };
  }

  private parseRuleExpression(
    start: Token,
    name: Token,
  ): TrackExpression | ProfileExpression | SolidExpression | BooleanExpression {
    this.advance(); // =
    const op = this.booleanOperator();
    if (op) {
      const { value, end } = this.parseBooleanCall(op, 1);
      if (end.span.line !== start.span.line)
        fail('LANG-E014', 'Boolean expressions must be on one line', end.span);
      this.assertLineEnd(end.span, 'LANG-E014');
      return {
        kind: 'booleanExpression',
        name: name.text,
        value,
        span: makeSpan(start.span, end.span),
      };
    }
    const solid = this.isSourceCall('solid');
    if (solid || this.isSourceCall('profile')) {
      const { source, end } = this.parseSourceCall();
      if (end.span.line !== start.span.line)
        fail('LANG-E014', 'Source expressions must be on one line', end.span);
      this.assertLineEnd(end.span, 'LANG-E014');
      if (solid)
        return {
          kind: 'solidExpression',
          name: name.text,
          solid: source.text,
          solidSpan: source.span,
          span: makeSpan(start.span, end.span),
        };
      return {
        kind: 'profileExpression',
        name: name.text,
        profile: source.text,
        profileSpan: source.span,
        span: makeSpan(start.span, end.span),
      };
    }
    const { operand, end } = this.parseTrackOperand(0);
    if (end.span.line !== start.span.line)
      fail('LANG-E014', 'Track expressions must be on one line', end.span);
    this.assertLineEnd(end.span, 'LANG-E014');
    return {
      kind: 'trackExpression',
      name: name.text,
      ...operand,
      span: makeSpan(start.span, end.span),
    };
  }

  private parseTrackOperand(depth: number): { operand: TrackOperand; end: Token } {
    const inverse = this.isPunctuation('~');
    if (inverse) this.advance();
    let token = this.expectIdentifier();
    const component = this.isPunctuation('(')
      ? TRACK_COMPONENTS.find((name) => name === token.text)
      : undefined;
    if (component) {
      this.advance();
      token = this.expectIdentifier();
    }
    const resample = token.text === 'resample' && this.isPunctuation('(');
    if (resample) {
      this.advance();
      token = this.expectIdentifier();
    }

    let end = token;
    let connection:
      | {
          driver: TrackOperand;
          guide: TrackOperand;
          radius: NumberLiteral | ParamReference | undefined;
          span: Span;
        }
      | undefined;
    if (this.isPunctuation('(')) {
      if (token.text !== 'connect')
        fail('LANG-E014', 'Expected a track name or connect', token.span);
      if (depth >= MAX_TRACK_LINKS)
        fail('LANG-E005', 'Track connection depth exceeded', token.span);
      this.advance();
      const driver = this.parseTrackOperand(depth + 1).operand;
      this.expectPunctuation(',');
      const guide = this.parseTrackOperand(depth + 1).operand;
      const radius = this.parseRadius();
      end = this.expectPunctuation(')');
      connection = { driver, guide, radius, span: makeSpan(token.span, end.span) };
    }
    const intervals = resample ? this.parseIntervals() : undefined;
    if (resample) end = this.expectPunctuation(')');
    if (component) end = this.expectPunctuation(')');
    const modifiers = {
      ...(intervals && { intervals }),
      ...(component && { component }),
      ...(inverse && { inverse: true as const }),
    };
    if (!connection)
      return { operand: { track: token.text, trackSpan: token.span, ...modifiers }, end };

    const { driver, guide, radius, span } = connection;
    const link = { guide, ...(radius && { radius }), span, ...modifiers };
    return { operand: { ...driver, links: [...(driver.links ?? []), link] }, end };
  }

  private parseProjection(): { projection: SurfaceProjection; end: Token } {
    this.advance(); // colon
    this.advance(); // project
    this.expectPunctuation('(');
    const name = this.expectIdentifier().text;
    let projection: SurfaceProjection = { target: name };
    if (name === 'surface' && this.isPunctuation('(')) {
      this.advance();
      projection = { target: this.expectIdentifier().text, alignNormal: true };
      this.expectPunctuation(')');
    }
    if (this.isPunctuation(')')) return { projection, end: this.advance() };
    const component = () => {
      this.expectPunctuation(',');
      return this.parseSignedNumber().value;
    };
    const direction = [component(), component(), component()] as const;
    const end = this.expectPunctuation(')');
    if (!direction.every(Number.isFinite) || direction.every((x) => x === 0))
      fail('LANG-E013', 'Projection requires a finite nonzero direction', end.span);
    return { projection: { ...projection, direction }, end };
  }

  private parseRule():
    | Rule
    | TrackExpression
    | ProfileExpression
    | SolidExpression
    | BooleanExpression {
    const start = this.advance();
    const nameToken = this.expectIdentifier();
    if (nameToken.text.toUpperCase() === 'MATERIAL')
      fail('MAT-E001', 'MATERIAL is reserved', nameToken.span);
    if (
      V1_COMMANDS.has(nameToken.text.toUpperCase()) &&
      (this.isPunctuation('=') || !PROFILE_COMMANDS.has(nameToken.text.toUpperCase()))
    ) {
      fail(
        'LANG-E015',
        `Rule name "${nameToken.text}" collides with a built-in drawable`,
        nameToken.span,
      );
    }
    if (this.isPunctuation('=')) return this.parseRuleExpression(start, nameToken);
    const iterators: RuleIterator[] = [];
    while (this.isPunctuation(':') || this.isPunctuation('*')) {
      const modeToken = this.advance();
      const inverse = this.isPunctuation('~');
      if (inverse) this.advance();
      let iteratorName = this.expectIdentifier();
      let component: TrackComponent | undefined;
      if (iteratorName.text !== 'resample' && this.isPunctuation('(')) {
        component = TRACK_COMPONENTS.find((name) => name === iteratorName.text);
        if (!component) fail('LANG-E014', 'Unknown track component', iteratorName.span);
        this.advance();
        iteratorName = this.expectIdentifier();
      }
      let end = iteratorName;
      let intervals: RuleIterator['intervals'];
      if (iteratorName.text === 'resample' && this.isPunctuation('(')) {
        this.advance();
        iteratorName = this.expectIdentifier();
        intervals = this.parseIntervals();
        end = this.expectPunctuation(')');
      }
      if (component) end = this.expectPunctuation(')');
      const connections = [];
      while (
        this.isPunctuation(':') &&
        this.peekAhead(1)?.text === 'connect' &&
        this.peekAhead(2)?.text === '('
      ) {
        const colon = this.advance();
        this.advance();
        this.expectPunctuation('(');
        const guide = this.expectIdentifier();
        const value = this.parseRadius();
        const radius = value?.kind === 'number' ? value.value : value?.name;
        end = this.expectPunctuation(')');
        connections.push({
          name: guide.text,
          ...(radius !== undefined ? { radius } : {}),
          span: makeSpan(colon.span, end.span),
        });
      }
      let projection: RuleIterator['projection'];
      if (
        this.isPunctuation(':') &&
        this.peekAhead(1)?.text === 'project' &&
        this.peekAhead(2)?.text === '('
      ) {
        if (iterators.length || modeToken.text !== '*')
          fail('LANG-E014', 'Projection requires one indexed iterator', this.peek().span);
        ({ projection, end } = this.parseProjection());
        if (this.isPunctuation(':') || this.isPunctuation('*'))
          fail('LANG-E014', 'Projection must end the iterator list', this.peek().span);
      }
      iterators.push({
        name: iteratorName.text,
        ...(projection && { projection }),
        ...(intervals && { intervals }),
        ...(component ? { component } : {}),
        ...(inverse ? { inverse: true } : {}),
        mode: modeToken.text === ':' ? 'attach' : 'iterate',
        span: makeSpan(modeToken.span, end.span),
        ...(connections.length ? { connections } : {}),
      });
    }

    let weight = 1;
    let weightParam: string | undefined;
    const weightStart = this.index;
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

    let fps: number | null = null;
    let fpsParam: string | undefined;
    const hasWeight = this.index !== weightStart;
    const fpsToken = this.peek();
    if (fpsToken.kind === 'identifier' && fpsToken.text === 'fps') {
      this.advance();
      const parsed = this.parseNumericValue();
      if (parsed.kind === 'param') {
        fpsParam = parsed.name;
      } else {
        if (!Number.isFinite(parsed.value) || parsed.value <= 0) {
          fail('LANG-E013', 'Rule fps must be a positive number', parsed.span);
        }
        fps = parsed.value;
      }
    }

    const cyclic = this.peek().kind === 'identifier' && this.peek().text === 'cyclic';
    if (cyclic) this.advance();
    const header = this.peek();
    if (header.kind === 'identifier' && header.text === 'spline') {
      if (iterators.length || hasWeight)
        fail('LANG-E009', 'Spline rules cannot have iterators or weights', header.span);
      this.advance();
      if (!this.isPunctuation('{'))
        fail('LANG-E009', 'Expected a body immediately after spline', this.peek().span);
      const { body, splineTimes } = this.parseSpline();
      return {
        kind: 'rule',
        name: nameToken.text,
        weight,
        iterators,
        fps,
        ...(fpsParam === undefined ? {} : { fpsParam }),
        body,
        ...(cyclic && { cyclic: true as const }),
        splineTimes,
        span: makeSpan(start.span, body.span),
      };
    }

    let animationMode: 'rigid' | 'dynamic' | undefined;
    let shared = false;
    for (;;) {
      const mode = this.peek();
      if (mode.kind !== 'identifier') break;
      if (mode.text === 'shared') {
        if (
          shared ||
          animationMode === 'dynamic' ||
          hasWeight ||
          iterators.length ||
          cyclic ||
          fps !== null ||
          fpsParam !== undefined
        )
          fail('LANG-E009', 'Shared rules require a single untimed rigid definition', mode.span);
        shared = true;
      } else if (mode.text === 'rigid' || mode.text === 'dynamic') {
        if (animationMode !== undefined || (shared && mode.text === 'dynamic'))
          fail('LANG-E009', 'Duplicate or incompatible animation mode', mode.span);
        animationMode = mode.text;
      } else break;
      this.advance();
    }
    if (shared) animationMode = 'rigid';
    if (animationMode !== undefined && !this.isPunctuation('{'))
      fail(
        'LANG-E009',
        'The animation mode must be the final rule header attribute',
        this.peek().span,
      );
    const body = this.parseShape();
    return {
      ...(cyclic && { cyclic: true as const }),
      ...(shared && { shared: true as const }),
      ...(animationMode === undefined ? {} : { animationMode }),
      kind: 'rule',
      name: nameToken.text,
      weight,
      iterators,
      fps,
      ...(weightParam === undefined ? {} : { weightParam }),
      ...(fpsParam === undefined ? {} : { fpsParam }),
      body,
      span: makeSpan(start.span, body.span),
    };
  }

  private parseSpline(): { body: Shape; splineTimes: number[] } {
    const open = this.expectPunctuation('{');
    const items: Command[] = [];
    const splineTimes: number[] = [];
    while (!this.isPunctuation('}')) {
      const key = this.peek();
      if (key.kind !== 'identifier' || key.text.toUpperCase() !== 'FRAME')
        fail('LANG-E009', 'Expected a timed FRAME in spline rule', key.span);
      this.advance();
      this.expectPunctuation('(');
      const time = this.parseSignedNumber();
      const previous = splineTimes.at(-1);
      if (
        !Number.isFinite(time.value) ||
        (previous === undefined ? time.value !== 0 : time.value <= previous)
      )
        fail('LANG-E013', 'Spline times must start at zero and strictly increase', time.span);
      this.expectPunctuation(')');
      const body = this.parseShape();
      for (const item of body.items)
        if (item.kind !== 'transform')
          fail('LANG-E009', 'Spline poses accept only transforms', item.span);
      splineTimes.push(time.value);
      items.push({ kind: 'command', name: 'FRAME', body, span: makeSpan(key.span, body.span) });
    }
    const close = this.advance();
    if (items.length < 2) fail('LANG-E013', 'A spline needs at least two timed frames', close.span);
    return { body: { kind: 'shape', items, span: makeSpan(open.span, close.span) }, splineTimes };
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
      if (this.isPunctuation('\\')) {
        items.push(this.parseContinuedItem());
        continue;
      }
      if (this.isRepeatStart()) {
        items.push(this.parseRepeat());
        continue;
      }
      if (token.kind !== 'identifier') {
        fail('LANG-E009', `Unexpected token "${token.text}"`, token.span);
      }
      if (token.text === 'fps' || token.text === 'rigid' || token.text === 'dynamic') {
        fail('LANG-E009', `${token.text} is a rule attribute, not a shape transform`, token.span);
      }
      if (token.text.toUpperCase() === 'MATERIAL') {
        items.push(this.parseMaterial());
        continue;
      }
      if (this.isTransformStart(token)) {
        items.push(this.parseTransform());
        continue;
      }
      if (this.isosurfaceNames.has(token.text) || this.contourRuleNames.has(token.text)) {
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

  private parseContinuedItem(): Command | Repeat {
    const marker = this.advance();
    let item: Command | Repeat;
    if (this.isRepeatStart()) item = this.parseRepeat();
    else {
      const t = this.peek();
      if (
        t.kind !== 'identifier' ||
        V1_TRANSFORM_KEYS.has(t.text) ||
        t.text.toUpperCase() === 'MATERIAL' ||
        V1_DIRECTIVES.has(t.text.toLowerCase()) ||
        ['rule', 'selector', 'param', 'preset', 'import', 'isosurface'].includes(
          t.text.toLowerCase(),
        )
      )
        fail('LANG-E009', 'Continuation requires a command or repeat', t.span);
      item = this.parseCommand(
        this.isosurfaceNames.has(t.text) ||
          this.contourRuleNames.has(t.text) ||
          !V1_COMMANDS.has(t.text.toUpperCase()),
      );
    }
    return { ...item, continuation: true, span: makeSpan(marker.span, item.span) };
  }

  private isRepeatStart(): boolean {
    const token = this.peek();
    if (token.kind === 'number') return true;
    if (this.isParamRefStart(token)) return true;
    if (token.kind === 'punctuation' && token.text === '/') return true;
    if (token.kind === 'punctuation' && (token.text === '+' || token.text === '-')) {
      return this.peekAhead(1)?.kind === 'number';
    }
    return false;
  }

  private parseRepeat(): Repeat {
    const start = this.peek();
    let count: number | null = null;
    let countParam: string | undefined;
    let total = 1;
    let totalParam: string | undefined;
    let totalSpecified = false;

    if (!this.isPunctuation('/')) {
      const parsed = this.parseNumericValue();
      if (parsed.kind === 'param') countParam = parsed.name;
      else count = parsed.value;
    }
    if (this.isPunctuation('/')) {
      totalSpecified = true;
      this.advance();
      const parsed = this.parseNumericValue();
      if (parsed.kind === 'param') totalParam = parsed.name;
      else total = parsed.value;
    }
    if (count === null && countParam === undefined && !totalSpecified) {
      fail('LANG-E013', 'Repeat requires a count or total', start.span);
    }

    if (!this.isPunctuation('*')) {
      fail('LANG-E009', 'Repeat expression requires *', this.peek().span);
    }
    this.advance();
    let includeZero = false;
    let closeText: '}' | ']';
    if (this.isPunctuation('[')) {
      this.advance();
      includeZero = true;
      closeText = ']';
    } else if (this.isPunctuation('{')) {
      this.advance();
      closeText = '}';
    } else {
      fail(
        'LANG-E014',
        'Repeat requires a transform list delimited by { } or [ ]',
        this.peek().span,
      );
    }

    const transforms: Transform[] = [];
    while (!this.isPunctuation(closeText)) {
      const token = this.peek();
      if (token.kind === 'eof') {
        fail('LANG-E001', 'Unterminated repeat transform list', token.span);
      }
      if (token.text.toUpperCase() === 'MATERIAL')
        fail('MAT-E004', 'MATERIAL is not a repeat transform', token.span);
      if (token.kind !== 'identifier' || !this.isTransformStart(token)) {
        fail('LANG-E009', 'Repeat transform list accepts transforms only', token.span);
      }
      transforms.push(this.parseTransform());
    }
    this.expectPunctuation(closeText);

    let body: Shape;
    if (this.isPunctuation('{')) {
      body = this.parseShape();
    } else if (this.isPunctuation('\\')) {
      const inner = this.parseContinuedItem();
      body = { kind: 'shape', items: [inner], span: inner.span };
    } else if (this.isRepeatStart()) {
      const inner = this.parseRepeat();
      body = { kind: 'shape', items: [inner], span: inner.span };
    } else {
      const token = this.peek();
      if (token.kind !== 'identifier') {
        fail('LANG-E009', `Unexpected repeat target "${token.text}"`, token.span);
      }
      if (token.text === 'fps' || token.text === 'rigid' || token.text === 'dynamic') {
        fail('LANG-E009', `${token.text} is not a repeat target`, token.span);
      }
      if (V1_TRANSFORM_KEYS.has(token.text)) {
        fail('LANG-E009', `Transform "${token.text}" is not a repeat target`, token.span);
      }
      const preserve =
        this.isosurfaceNames.has(token.text) ||
        this.contourRuleNames.has(token.text) ||
        !V1_COMMANDS.has(token.text.toUpperCase());
      const command = this.parseCommand(preserve);
      body = { kind: 'shape', items: [command], span: command.span };
    }

    return {
      kind: 'repeat',
      count,
      total,
      ...(countParam === undefined ? {} : { countParam }),
      ...(totalParam === undefined ? {} : { totalParam }),
      includeZero,
      transforms,
      body,
      span: makeSpan(start.span, body.span),
    };
  }

  private materialName(): IdentifierLiteral {
    const token = this.expectIdentifier();
    return { kind: 'identifier', value: token.text, span: token.span };
  }

  private parseMaterialDeclaration(): MaterialDeclaration {
    const start = this.advance();
    const name = this.expectIdentifier();
    let parent: IdentifierLiteral | undefined;
    if (this.isPunctuation(':')) {
      this.advance();
      parent = this.materialName();
    }
    const body = this.parseMaterialBlock();
    return {
      kind: 'materialDeclaration',
      name: name.text,
      nameSpan: name.span,
      ...(parent && { parent }),
      body,
      span: makeSpan(start.span, body.span),
    };
  }

  private parseMaterial(): Material {
    const start = this.advance();
    const reference = this.isPunctuation('{') ? undefined : this.materialName();
    if (reference && !this.isPunctuation('{')) {
      return {
        kind: 'material',
        reference,
        properties: [],
        span: makeSpan(start.span, reference.span),
      };
    }
    return this.parseMaterialBlock(start.span, reference);
  }

  private parseMaterialBlock(start = this.peek().span, reference?: IdentifierLiteral): Material {
    this.expectPunctuation('{');
    const properties: Material['properties'][number][] = [];
    const seen = new Set<string>();
    while (!this.isPunctuation('}')) {
      const key = this.expectIdentifier();
      if (!Object.hasOwn(MATERIAL_PROPERTIES, key.text))
        fail('MAT-E001', `Unknown material property ${key.text}`, key.span);
      const arity = MATERIAL_PROPERTIES[key.text as keyof typeof MATERIAL_PROPERTIES];
      if (arity === undefined || seen.has(key.text))
        fail('MAT-E001', `Unknown or duplicate material property "${key.text}"`, key.span);
      seen.add(key.text);
      if (arity === 0) {
        const value = this.advance();
        let text: string;
        if (key.text === 'interpolation') {
          if (value.kind !== 'identifier')
            fail('MAT-E001', 'Expected interpolation identifier', value.span);
          text = value.text;
        } else {
          if (value.kind !== 'string' || typeof value.value !== 'string')
            fail('MAT-E001', 'Expected material string literal', value.span);
          text = value.value;
        }
        properties.push({
          name: key.text,
          values: [],
          text,
          span: makeSpan(key.span, value.span),
        });
        continue;
      }
      const values: (NumberLiteral | ParamReference)[] = [];
      for (let i = 0; i < arity; i++) {
        if (['uvscale', 'uvoffset'].includes(key.text) && this.isPunctuation('}'))
          fail('MAT-E001', 'Missing UV component', this.peek().span);
        values.push(this.parseNumericArgument());
      }
      properties.push({
        name: key.text,
        values,
        span: makeSpan(key.span, values[values.length - 1]?.span ?? key.span),
      });
    }
    return {
      kind: 'material',
      ...(reference && { reference }),
      properties,
      span: makeSpan(start, this.advance().span),
    };
  }

  private parseNumericArgument(): NumberLiteral | ParamReference {
    const n = this.parseNumericValue();
    return n.kind === 'param' ? { kind: 'paramref', name: n.name, span: n.span } : n;
  }

  private isTransformStart(token: Token): boolean {
    if (V1_TRANSFORM_KEYS.has(token.text)) return true;
    // A bare q can still call a rule, including before a parameterized repeat.
    if (token.text !== 'q' || !this.isParamRefStart(this.peekAhead(1))) return false;
    const after = this.peekAhead(3)?.text;
    return after !== '*' && after !== '/';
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
        const after = this.peekAhead(1);
        const unitWins =
          isAngleUnit(next.text) &&
          (!V1_TRANSFORM_KEYS.has(next.text) ||
            (!this.isParamRefStart(after) && !this.isSignedNumberStart(after, 1)));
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

  private parseAnchor() {
    if (!this.isPunctuation('[')) return;
    this.advance();
    const label = this.advance();
    if (
      label.kind !== 'string' ||
      typeof label.value !== 'string' ||
      !label.value.length ||
      label.value.length > 256
    )
      fail('LANG-E009', 'Expected an anchor label of 1–256 characters', label.span);
    const close = this.expectPunctuation(']');
    return { name: label.value, end: close.span };
  }

  private parseCommand(preserveName: boolean): Command {
    const nameToken = this.advance();
    if (nameToken.text === 'sample' && this.isPunctuation('(')) {
      this.advance();
      const target = this.expectIdentifier();
      this.expectPunctuation(',');
      const reverse = this.peek().kind === 'identifier' && this.peek().text === 'reverse';
      if (reverse) this.advance();
      const offset = this.parseNumericArgument();
      const close = this.expectPunctuation(')');
      const label = this.parseAnchor();
      const body = this.isPunctuation('{') ? this.parseShape() : null;
      return {
        kind: 'command',
        ...(label && { anchor: label.name }),
        name: target.text,
        sample: { offset, reverse },
        body,
        span: makeSpan(nameToken.span, body?.span ?? label?.end ?? close.span),
      };
    }
    const name = preserveName ? nameToken.text : nameToken.text.toUpperCase();
    if (!preserveName && !V1_COMMANDS.has(name)) {
      fail('LANG-E009', `Unknown command "${nameToken.text}"`, nameToken.span);
    }

    if (!preserveName && name === 'BEZIERTO') {
      this.expectPunctuation('(');
      const bezier: (NumberLiteral | ParamReference)[] = [];
      for (let i = 0; i < 6; i++) {
        if (i) this.expectPunctuation(',');
        bezier.push(this.parseNumericArgument());
      }
      if (this.isPunctuation(',')) {
        this.advance();
        const count = this.parseNumericArgument();
        if (count.kind === 'number' && !validBezierSegments(count.value))
          fail('LANG-E009', 'BEZIERTO needs 1 to 256 whole segments', count.span);
        bezier.push(count);
      }
      const close = this.expectPunctuation(')');
      if (this.isPunctuation('{'))
        fail('LANG-E009', 'BEZIERTO does not accept a body', this.peek().span);
      // A differently cased rule may own the uppercase spelling.
      return {
        kind: 'command',
        name: nameToken.text,
        body: null,
        bezier,
        span: makeSpan(nameToken.span, close.span),
      };
    }
    if (!preserveName && name === 'BEVEL') {
      this.expectPunctuation('{');
      const values: Record<string, number> = {};
      const seen = new Set<string>();
      let permissive: boolean | undefined;
      let edgecollapse: boolean | undefined;
      while (!this.isPunctuation('}')) {
        const key = this.expectIdentifier();
        if (
          !['width', 'depth', 'segments', 'permissive', 'miterlimit', 'edgecollapse'].includes(
            key.text,
          ) ||
          seen.has(key.text)
        )
          fail('LANG-E009', 'Invalid BEVEL property', key.span);
        seen.add(key.text);
        if (key.text === 'permissive' || key.text === 'edgecollapse') {
          const value = this.expectIdentifier();
          if (value.text !== 'true' && value.text !== 'false')
            fail('LANG-E009', `${key.text} requires true/false`, value.span);
          if (key.text === 'permissive') permissive = value.text === 'true';
          else edgecollapse = value.text === 'true';
        } else values[key.text] = this.parseSignedNumber().value;
      }
      const end = this.expectPunctuation('}');
      const width = values.width;
      const depth = values.depth ?? width;
      const segments = values.segments ?? 1;
      const miterlimit = values.miterlimit;
      if (miterlimit !== undefined && (!Number.isFinite(miterlimit) || miterlimit < 1))
        fail('LANG-E009', 'Invalid miterlimit', nameToken.span);
      if (
        width === undefined ||
        depth === undefined ||
        !Number.isFinite(width) ||
        !Number.isFinite(depth) ||
        width <= 0 ||
        depth <= 0 ||
        !Number.isInteger(segments) ||
        segments < 1 ||
        segments > 32
      )
        fail('LANG-E009', 'Invalid BEVEL dimensions', nameToken.span);
      return {
        kind: 'command',
        name,
        body: null,
        bevel: {
          width,
          depth,
          segments,
          ...(permissive === undefined ? {} : { permissive }),
          ...(edgecollapse === undefined ? {} : { edgecollapse }),
          ...(miterlimit === undefined ? {} : { miterlimit }),
        },
        span: makeSpan(nameToken.span, end.span),
      };
    }
    if (!preserveName && name === 'RAILWARP') {
      this.expectPunctuation('(');
      const lower = this.expectIdentifier().text;
      this.expectPunctuation(',');
      const upper = this.expectIdentifier().text;
      this.expectPunctuation(')');
      if (!this.isPunctuation('{')) fail('LANG-E009', 'RAILWARP requires a body', nameToken.span);
      const body = this.parseShape();
      return {
        kind: 'command',
        name,
        body,
        rails: { lower, upper },
        span: makeSpan(nameToken.span, body.span),
      };
    }
    if (!preserveName && name === 'UVRECT') {
      this.expectPunctuation('(');
      const values: number[] = [];
      for (let i = 0; i < 4; i++) {
        if (i) this.expectPunctuation(',');
        values.push(this.parseSignedNumber().value);
      }
      const end = this.expectPunctuation(')');
      const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = values;
      if (!values.every(Number.isFinite) || x1 <= x0 || y1 <= y0 || this.isPunctuation('{'))
        fail('LANG-E009', 'Invalid UVRECT', nameToken.span);
      return {
        kind: 'command',
        name,
        body: null,
        uvrect: [x0, y0, x1, y1],
        span: makeSpan(nameToken.span, end.span),
      };
    }
    if (!preserveName && name === 'MESH') {
      this.expectPunctuation('(');
      const resource = this.advance();
      if (
        resource.kind !== 'string' ||
        typeof resource.value !== 'string' ||
        !resource.value.length ||
        resource.value.length > 256
      )
        fail('LANG-E009', 'MESH requires a nonempty resource name <=256 characters', resource.span);
      const close = this.expectPunctuation(')');
      const label = this.parseAnchor();
      const body = this.isPunctuation('{') ? this.parseShape() : null;
      return {
        kind: 'command',
        ...(label && { anchor: label.name }),
        name,
        mesh: resource.value,
        body,
        span: makeSpan(nameToken.span, body?.span ?? label?.end ?? close.span),
      };
    }
    if (!preserveName && name === 'GLYPHS') {
      this.expectPunctuation('(');
      const font = this.advance();
      if (font.kind !== 'string' || typeof font.value !== 'string' || !font.value.length)
        fail('LANG-E009', 'GLYPHS requires a resource string', font.span);
      this.expectPunctuation(',');
      const text = this.advance();
      if (text.kind !== 'string' || typeof text.value !== 'string')
        fail('LANG-E009', 'GLYPHS requires a text string', text.span);
      let tolerance = 0.002;
      if (this.isPunctuation(',')) {
        this.advance();
        const t = this.advance();
        if (
          t.kind !== 'number' ||
          typeof t.value !== 'number' ||
          !Number.isFinite(t.value) ||
          t.value <= 0
        )
          fail('LANG-E009', 'Invalid glyph tolerance', t.span);
        tolerance = t.value;
      }
      const close = this.expectPunctuation(')');
      if (this.isPunctuation('{'))
        fail('LANG-E009', 'GLYPHS does not accept a body', this.peek().span);
      return {
        kind: 'command',
        name,
        body: null,
        glyphs: { font: font.value, text: text.value, tolerance },
        span: makeSpan(nameToken.span, close.span),
      };
    }
    let profile: string | undefined;
    let end = nameToken.span;
    if (this.isPunctuation('(')) {
      if (preserveName || (name !== 'LINETO' && name !== 'ALINETO')) {
        fail(
          'LANG-E009',
          'Line profile selectors are only valid on LINETO and ALINETO',
          this.peek().span,
        );
      }
      this.advance();
      if (this.isPunctuation(')')) {
        fail('LANG-E014', 'Line profile selector requires a rule name', this.peek().span);
      }
      const profileToken = this.isSourceCall('profile')
        ? this.parseSourceCall().source
        : this.expectIdentifier();
      const close = this.expectPunctuation(')');
      profile = profileToken.text;
      end = close.span;
    }

    const label = this.parseAnchor();
    if (label) {
      if (
        !preserveName &&
        ![
          'BALL',
          'VERTEX',
          'FRAME',
          'MOVETO',
          'AMOVETO',
          'SLINETO',
          'BLENDTO',
          'LINETO',
          'ALINETO',
        ].includes(name)
      )
        fail('LANG-E009', 'Expected a spatial invocation for this anchor', nameToken.span);
      end = label.end;
    }
    let body: Shape | null = null;
    if (this.isPunctuation('{')) {
      body = this.parseShape();
      end = body.span;
    }
    if (!preserveName && name === 'CONTOUR' && body === null) {
      fail('LANG-E009', 'CONTOUR requires a body', nameToken.span);
    }
    return {
      kind: 'command',
      name,
      body,
      ...(profile === undefined ? {} : { profile }),
      ...(label && { anchor: label.name }),
      span: makeSpan(nameToken.span, end),
    };
  }

  private parseSelector(): Selector {
    const start = this.advance();
    const nameToken = this.expectIdentifier();
    if (nameToken.text.toUpperCase() === 'MATERIAL')
      fail('MAT-E001', 'MATERIAL is reserved', nameToken.span);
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
    if (nameToken.text.toUpperCase() === 'MATERIAL')
      fail('MAT-E001', 'MATERIAL is reserved', nameToken.span);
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
    if (name === 'lightrule') {
      if (this.lightRuleSeen) {
        fail('LANG-E011', 'Duplicate lightrule declaration', start.span);
      }
      this.lightRuleSeen = true;
    }
    if (name === 'cameratarget') {
      if (this.cameraTargetSeen) {
        fail('LANG-E011', 'Duplicate cameratarget declaration', start.span);
      }
      this.cameraTargetSeen = true;
    }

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

  private parsePropertyNumber(label: string): {
    readonly value: number;
    readonly span: Span;
  } {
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

  private isSignedNumberStart(token: Token | undefined, offset = 0): boolean {
    if (!token) return false;
    if (token.kind === 'number') return true;
    if (token.kind === 'punctuation' && (token.text === '+' || token.text === '-')) {
      const next = this.peekAhead(offset + 1);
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
