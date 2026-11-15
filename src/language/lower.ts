import {
  type Document,
  IR_VERSION,
  type IrDiagnostic,
  type IrExpression,
  type Rule as IrRule,
  type Selector as IrSelector,
  type Shape as IrShape,
  type ShapeItem as IrShapeItem,
  type IsoProperty,
  type IsosurfaceDef,
  type SceneDef,
  type Settings,
  type SourceRef,
  type UniformDef,
  type Vec3,
  type Vec4,
  validateDocument,
} from '../ir/index.js';
import type {
  Command as AstCommand,
  IsoProperty as AstIsoProperty,
  Rule as AstRule,
  Selector as AstSelector,
  Shape as AstShape,
  ShapeItem as AstShapeItem,
  Transform as AstTransform,
  Directive,
  DirectiveValue,
  Isosurface,
  Program,
} from './ast.js';
import type { ExprNode } from './expression.js';
import type { Span } from './token.js';

export interface LowerOptions {
  /** Source URI stored in the sources table; defaults to null. */
  readonly uri?: string | null;
  /** Optional content hash stored in the sources table; defaults to null. */
  readonly hash?: string | null;
}

export type LowerResult =
  | {
      readonly ok: true;
      readonly document: Document;
      readonly diagnostics: readonly [];
    }
  | {
      readonly ok: false;
      readonly document: null;
      readonly diagnostics: readonly IrDiagnostic[];
    };

class LowerFailure extends Error {
  readonly diagnostic: IrDiagnostic;

  constructor(diagnostic: IrDiagnostic) {
    super(diagnostic.message);
    this.name = 'LowerFailure';
    this.diagnostic = diagnostic;
  }
}

function fail(path: string, message: string): never {
  throw new LowerFailure({ code: 'IR-E002', path, message });
}

export function lowerProgram(
  program: Program,
  source: string,
  options: LowerOptions = {},
): LowerResult {
  try {
    const document = buildDocument(program, source, options);
    const validated = validateDocument(document);
    if (!validated.ok) {
      return { ok: false, document: null, diagnostics: validated.diagnostics };
    }
    return { ok: true, document: validated.value, diagnostics: [] };
  } catch (error) {
    if (error instanceof LowerFailure) {
      return { ok: false, document: null, diagnostics: [error.diagnostic] };
    }
    const message = error instanceof Error ? error.message : 'Lowering failed';
    return { ok: false, document: null, diagnostics: [{ code: 'IR-E002', path: '$', message }] };
  }
}

function buildDocument(program: Program, source: string, options: LowerOptions): Document {
  const rules: IrRule[] = [];
  const selectors: IrSelector[] = [];
  const uniforms: UniformDef[] = [];
  const isosurfaces: IsosurfaceDef[] = [];

  let angleMode = 'degrees';
  let startshape: string | null = null;
  let minsize: number | null = null;
  let duration: number | null = null;
  let background: Vec4 | null = null;
  let hashsize: number | null = null;
  let cellsize: number | null = null;
  let center = false;
  let normal: Vec3 | null = null;
  let linerule: string | null = null;
  let camerarule: string | null = null;
  let evalmode: 'bfs' | 'dfs' | null = null;
  let wrapmode: 'none' | 'repeat' | 'clamp' | null = null;

  for (const statement of program.statements) {
    switch (statement.kind) {
      case 'rule':
        rules.push(lowerRule(statement));
        break;
      case 'selector':
        selectors.push(lowerSelector(statement));
        break;
      case 'isosurface':
        isosurfaces.push(lowerIsosurface(statement));
        break;
      case 'directive':
        switch (statement.name) {
          case 'angle':
            angleMode = directiveIdentifier(statement, 'scene.settings.angleMode');
            break;
          case 'startshape':
            startshape = directiveIdentifier(statement, 'scene.settings.startshape');
            break;
          case 'minsize':
            minsize = directiveNumber(statement, 'scene.settings.minsize');
            break;
          case 'duration':
            duration = directiveNumber(statement, 'scene.settings.duration');
            break;
          case 'background':
            background = directiveBackground(statement);
            break;
          case 'hashsize':
            hashsize = directiveNumber(statement, 'scene.settings.hashsize');
            break;
          case 'cellsize': {
            const value = directiveNumber(statement, 'scene.settings.cellsize');
            if (Number.isFinite(value) && value <= 0) {
              fail('scene.settings.cellsize', 'cellsize must be positive');
            }
            cellsize = value;
            break;
          }
          case 'center':
            directiveArity(statement.values, 0, 0, 'scene.settings.center');
            center = true;
            break;
          case 'normal':
            normal = directiveNormal(statement);
            break;
          case 'linerule':
            linerule = directiveIdentifier(statement, 'scene.settings.linerule');
            break;
          case 'camerarule':
            camerarule = directiveIdentifier(statement, 'scene.settings.camerarule');
            break;
          case 'evalmode':
            evalmode = directiveEnum(statement, ['bfs', 'dfs'] as const, 'scene.settings.evalmode');
            break;
          case 'wrapmode':
            wrapmode = directiveEnum(
              statement,
              ['none', 'repeat', 'clamp'] as const,
              'scene.settings.wrapmode',
            );
            break;
          case 'uniform':
            uniforms.push(lowerUniform(statement, uniforms.length));
            break;
          default:
            fail('scene.settings', `Unknown directive "${statement.name}"`);
        }
        break;
    }
  }

  const settings: Settings = {
    angleMode,
    startshape,
    minsize,
    duration,
    background,
    hashsize,
    cellsize,
    center,
    normal,
    linerule,
    camerarule,
    evalmode,
    wrapmode,
    uniforms,
    isosurfaces,
  };

  const scene: SceneDef = {
    rules,
    selectors,
    settings,
    sources: [
      {
        id: 0,
        uri: options.uri ?? null,
        length: source.length,
        hash: options.hash ?? null,
      },
    ],
  };

  return { irVersion: IR_VERSION, scene };
}

function lowerRule(rule: AstRule): IrRule {
  return {
    kind: 'rule',
    name: rule.name,
    weight: rule.weight,
    body: lowerShape(rule.body),
    source: toSourceRef(rule.span),
  };
}

function lowerSelector(selector: AstSelector): IrSelector {
  return {
    kind: 'selector',
    name: selector.name,
    strategy: selector.strategy,
    arg: selector.arg,
    source: toSourceRef(selector.span),
  };
}

function lowerShape(shape: AstShape): IrShape {
  return {
    kind: 'shape',
    items: shape.items.map(lowerShapeItem),
    source: toSourceRef(shape.span),
  };
}

function lowerShapeItem(item: AstShapeItem): IrShapeItem {
  if (item.kind === 'transform') {
    const transform: AstTransform = item;
    return {
      kind: 'transform',
      key: transform.key,
      value: transform.value,
      unit: transform.unit,
      source: toSourceRef(transform.span),
    };
  }
  const command: AstCommand = item;
  return {
    kind: 'command',
    name: command.name,
    body: command.body === null ? null : lowerShape(command.body),
    source: toSourceRef(command.span),
  };
}

function lowerUniform(directive: Directive, index: number): UniformDef {
  const path = `scene.settings.uniforms[${index}]`;
  const first = directive.values[0];
  if (first === undefined || (first.kind !== 'identifier' && first.kind !== 'arrayref')) {
    fail(path, 'Uniform requires a name or name[index]');
  }

  const numbers: number[] = [];
  for (const value of directive.values.slice(1)) {
    if (value.kind !== 'number') {
      fail(`${path}.values`, 'Uniform values must be numbers');
    }
    numbers.push(value.value);
  }
  if (numbers.length === 0) {
    fail(`${path}.values`, 'Uniform requires at least one numeric value');
  }

  return {
    name: first.kind === 'arrayref' ? first.name : first.value,
    index: first.kind === 'arrayref' ? first.index : null,
    values: numbers,
    source: toSourceRef(directive.span),
  };
}

function lowerIsosurface(isosurface: Isosurface): IsosurfaceDef {
  return {
    kind: 'isosurface',
    name: isosurface.name,
    properties: isosurface.properties.map(lowerIsoProperty),
    source: toSourceRef(isosurface.span),
  };
}

function lowerIsoProperty(property: AstIsoProperty): IsoProperty {
  if (property.kind === 'axis-range') {
    return {
      kind: 'axis-range',
      axis: property.axis,
      min: property.min,
      max: property.max,
      resolution: property.resolution,
    };
  }
  return { kind: 'function', expression: lowerExpression(property.expression) };
}

function lowerExpression(expression: ExprNode): IrExpression {
  switch (expression.kind) {
    case 'number':
      return { kind: 'number', value: expression.value };
    case 'variable':
      return { kind: 'variable', name: expression.name };
    case 'unary':
      return {
        kind: 'unary',
        operator: expression.operator,
        operand: lowerExpression(expression.operand),
      };
    case 'binary':
      return {
        kind: 'binary',
        operator: expression.operator,
        left: lowerExpression(expression.left),
        right: lowerExpression(expression.right),
      };
    case 'call':
      return {
        kind: 'call',
        name: expression.name,
        args: expression.args.map(lowerExpression),
      };
  }
}

function directiveArity(
  values: readonly DirectiveValue[],
  min: number,
  max: number,
  path: string,
): void {
  if (values.length < min || values.length > max) {
    fail(path, `Expected ${min}..${max} directive value(s)`);
  }
}

function directiveIdentifier(directive: Directive, path: string): string {
  directiveArity(directive.values, 1, 1, path);
  const value = directive.values[0];
  if (value?.kind !== 'identifier') {
    fail(path, 'Expected an identifier directive value');
  }
  return value.value;
}

function directiveNumber(directive: Directive, path: string): number {
  directiveArity(directive.values, 1, 1, path);
  const value = directive.values[0];
  if (value?.kind !== 'number') {
    fail(path, 'Expected a numeric directive value');
  }
  return value.value;
}

function directiveBackground(directive: Directive): Vec4 {
  const path = 'scene.settings.background';
  directiveArity(directive.values, 3, 4, path);
  const numbers = directive.values.map((value, index) => {
    if (value.kind !== 'number') {
      fail(`${path}[${index}]`, 'Expected a numeric directive value');
    }
    return value.value;
  });
  const [red = 0, green = 0, blue = 0, alpha = 1] = numbers;
  return [red, green, blue, alpha];
}

function directiveNormal(directive: Directive): Vec3 {
  const path = 'scene.settings.normal';
  directiveArity(directive.values, 3, 3, path);
  const [x, y, z] = directive.values.map((value, index) => {
    if (value.kind !== 'number') {
      fail(`${path}[${index}]`, 'Expected a numeric directive value');
    }
    return value.value;
  });
  return [x ?? 0, y ?? 0, z ?? 0];
}

function directiveEnum<T extends string>(
  directive: Directive,
  allowed: readonly T[],
  path: string,
): T {
  const value = directiveIdentifier(directive, path);
  if (!allowed.includes(value as T)) {
    fail(path, `Expected one of ${allowed.join(', ')}`);
  }
  return value as T;
}

function toSourceRef(span: Span): SourceRef {
  return {
    sourceId: 0,
    start: span.start,
    end: span.end,
    line: span.line,
    column: span.column,
  };
}
