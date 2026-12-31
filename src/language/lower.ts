import { validBezierSegments } from '../ir/bezier.js';
import type {
  CommandInvocation,
  Document,
  IrDiagnostic,
  IrExpression,
  Repeat as IrRepeat,
  Rule as IrRule,
  Selector as IrSelector,
  Shape as IrShape,
  ShapeItem as IrShapeItem,
  Transform as IrTransform,
  IsoProperty,
  IsosurfaceDef,
  RuleIterator,
  ScalarTransform,
  SceneDef,
  Settings,
  SourceRef,
  UniformDef,
  Vec3,
  Vec4,
} from '../ir/index.js';
import { IR_VERSION, validateDocument } from '../ir/index.js';
import { validIntervals } from '../ir/intervals.js';
import {
  DISPLACEMENT_PROPERTIES,
  MATERIAL_PROPERTIES,
  type MaterialPatch,
  mergeMaterials,
  validateMaterialPatch,
} from '../materials/index.js';
import type {
  Command as AstCommand,
  IsoProperty as AstIsoProperty,
  Preset as AstPreset,
  Repeat as AstRepeat,
  Rule as AstRule,
  Selector as AstSelector,
  Shape as AstShape,
  ShapeItem as AstShapeItem,
  Transform as AstTransform,
  Directive,
  DirectiveValue,
  Isosurface,
  Material,
  MaterialDeclaration,
  NumberLiteral,
  ParamReference,
  Program,
} from './ast.js';
import type { ExprNode } from './expression.js';
import { ModuleScope } from './namespaces.js';
import {
  type ModuleResolver,
  type ParamDef,
  type ParamDiagnostic,
  type ParamValue,
  type PresetDef,
  bindParams,
  resolveNumericParam,
  validateParamDeclaration,
  validatePresets,
} from './params.js';
import { parse } from './parser.js';
import { type UnitStatement, bindRuleExpressions } from './rule-expressions.js';
import type { Span } from './token.js';
import { toRadians, validLiveAngle } from './units.js';

export interface LowerOptions {
  /** Source URI stored in the sources table; defaults to null. */
  readonly uri?: string | null;
  /** Optional content hash stored in the sources table; defaults to null. */
  readonly hash?: string | null;
  /** Supplied parameter values; declarations and defaults live in the source. */
  readonly params?: Readonly<Record<string, ParamValue>>;
  /** Injected module resolver; the core never reads files or the network. */
  readonly resolver?: ModuleResolver;
}

export interface LowerDiagnostic {
  readonly code: string;
  readonly message: string;
  readonly path?: string;
  readonly span?: Span;
  readonly sourceId?: number;
}

export type LowerResult =
  | {
      readonly ok: true;
      readonly document: Document;
      readonly params: readonly ParamDef[];
      readonly presets: readonly PresetDef[];
      readonly diagnostics: readonly [];
    }
  | {
      readonly ok: false;
      readonly document: null;
      readonly diagnostics: readonly LowerDiagnostic[];
    };

const ROTATION_KEYS: ReadonlySet<string> = new Set(['rx', 'ry', 'rz']);

interface NumericBindings {
  readonly values: Readonly<Record<string, ParamValue>>;
  readonly live: ReadonlyMap<string, ParamDef>;
}

function constantParam(name: string, bindings: NumericBindings, span: Span) {
  if (bindings.live.has(name))
    return {
      ok: false,
      diagnostic: {
        code: 'PARAM-E005',
        message: `Live parameter "${name}" requires a rigid translation or rotation`,
        span,
      },
    } as const;
  return resolveNumericParam(name, bindings.values, span);
}

interface LowerContext {
  readonly profiles: ReadonlyMap<string, string>;
  readonly materials: ReadonlyMap<string, MaterialPatch>;
  readonly sourceId: number;
  readonly bindings: NumericBindings;
}

interface BuildResult {
  readonly document: Document;
  readonly params: readonly ParamDef[];
  readonly presets: readonly PresetDef[];
}

class LowerFailure extends Error {
  readonly diagnostic: LowerDiagnostic;

  constructor(diagnostic: LowerDiagnostic) {
    super(diagnostic.message);
    this.name = 'LowerFailure';
    this.diagnostic = diagnostic;
  }
}

function failIr(path: string, message: string): never {
  throw new LowerFailure({ code: 'IR-E002', path, message });
}

function failAt(
  code: string,
  message: string,
  span: Span | undefined,
  sourceId: number | undefined,
): never {
  const diagnostic: LowerDiagnostic = { code, message };
  throw new LowerFailure(
    span === undefined || sourceId === undefined ? diagnostic : { ...diagnostic, span, sourceId },
  );
}

function failParam(diagnostic: ParamDiagnostic, sourceId: number): never {
  throw new LowerFailure({
    code: diagnostic.code,
    message: diagnostic.message,
    ...(diagnostic.span === undefined ? {} : { span: diagnostic.span, sourceId }),
  });
}

export function lowerProgram(
  program: Program,
  source: string,
  options: LowerOptions = {},
): LowerResult {
  return lowerWithBindings(program, source, options);
}

// The side table belongs to a compiled model only. Public lowering and IR
// serialization keep their original result shape.
export function lowerWithBindings(
  program: Program,
  source: string,
  options: LowerOptions,
  tracks?: Map<string, RuleIterator>,
): LowerResult {
  try {
    const built = buildDocument(program, source, options, tracks);
    const validated = validateDocument(built.document);
    if (!validated.ok) {
      return {
        ok: false,
        document: null,
        diagnostics: validated.diagnostics.map(toLowerDiagnostic),
      };
    }
    return {
      ok: true,
      document: validated.value,
      params: built.params,
      presets: built.presets,
      diagnostics: [],
    };
  } catch (error) {
    if (error instanceof LowerFailure) {
      return { ok: false, document: null, diagnostics: [error.diagnostic] };
    }
    const message = error instanceof Error ? error.message : 'Lowering failed';
    return {
      ok: false,
      document: null,
      diagnostics: [{ code: 'IR-E002', path: '$', message }],
    };
  }
}

function toLowerDiagnostic(diagnostic: IrDiagnostic): LowerDiagnostic {
  return {
    code: diagnostic.code,
    message: diagnostic.message,
    path: diagnostic.path,
  };
}

function buildDocument(
  program: Program,
  source: string,
  options: LowerOptions,
  tracks?: Map<string, RuleIterator>,
): BuildResult {
  const sources: SceneDef['sources'][number][] = [
    {
      id: 0,
      uri: options.uri ?? null,
      length: source.length,
      hash: options.hash ?? null,
    },
  ];
  const expanded: UnitStatement[] = [];
  const root = new ModuleScope();
  const scopes = [root];
  expandProgram(
    program,
    0,
    options.resolver,
    sources,
    scopes,
    expanded,
    new Set<string>(),
    new Set<string>(),
  );

  // Keep the original expansion for flat programs. A second pass for
  // aliases sees declarations from later statements and flat imports too.
  const statements = scopes.every((scope) => scope === root)
    ? expanded
    : expanded.flatMap((entry) => {
        const scope = scopes[entry.sourceId];
        if (!scope) failIr('scene.sources', 'Missing module scope');
        const statement = scope.bind(entry.statement, entry.sourceId, root, namespaceConflict);
        return statement ? [{ statement, sourceId: entry.sourceId }] : [];
      });
  const params = collectParams(statements, options.params, sources, options.resolver, scopes);
  const presets = collectPresets(statements, params.defs);
  const bindings = {
    values: params.values,
    live: new Map(params.defs.filter((def) => def.live).map((def) => [def.name, def])),
  };
  const materials = collectMaterials(statements, bindings);

  const {
    units: bound,
    profiles,
    profileOperations,
    solidOperations,
  } = bindRuleExpressions(
    statements,
    (arg, sourceId) => lowerIntervals(arg, { bindings, sourceId }),
    (message, span, sourceId) => failAt('LANG-E016', message, span, sourceId),
    tracks,
  );

  const rules: IrRule[] = [];
  const selectors: IrSelector[] = [];
  const uniforms: UniformDef[] = [];
  const isosurfaces: IsosurfaceDef[] = [];

  let angleMode = 'degrees';
  let startshape: string | null = null;
  let minsize: number | null = null;
  let duration: number | null = null;
  let fov: number | undefined;
  let fovParam: string | undefined;
  let fps: number | null = null;
  let maxiter: number | null = null;
  let lightRule: string | null = null;
  let lightRuleSeen = false;
  let cameraTarget: string | null = null;
  let cameraTargetSeen = false;
  let background: Vec4 | null = null;
  let hashsize: number | null = null;
  let cellsize: number | null = null;
  let center = false;
  let normal: Vec3 | null = null;
  let linerule: string | null = null;
  let camerarule: string | null = null;
  let rigidchecks: Settings['rigidchecks'];
  let evalmode: 'bfs' | 'dfs' | null = null;
  let wrapmode: 'none' | 'repeat' | 'clamp' | null = null;
  const selectorNames = new Set<string>();

  for (const { statement, sourceId } of bound) {
    const context: LowerContext = { sourceId, bindings, materials, profiles };
    switch (statement.kind) {
      case 'import':
      case 'param':
      case 'preset':
      case 'materialDeclaration':
        break;
      case 'rule':
        rules.push(lowerRule(statement, context));
        break;
      case 'selector':
        if (selectorNames.has(statement.name)) {
          failAt(
            'LANG-E011',
            `Duplicate selector "${statement.name}"`,
            statement.span,
            context.sourceId,
          );
        }
        selectorNames.add(statement.name);
        selectors.push(lowerSelector(statement, context));
        break;
      case 'isosurface':
        isosurfaces.push(lowerIsosurface(statement, context));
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
            minsize = directiveNumber(statement, 'scene.settings.minsize', context);
            break;
          case 'duration':
            duration = directiveNumber(statement, 'scene.settings.duration', context);
            break;
          case 'fov': {
            const arg = statement.values[0];
            fovParam =
              arg?.kind === 'paramref' && context.bindings.live.has(arg.name)
                ? arg.name
                : undefined;
            if (fovParam !== undefined) {
              const value = resolveNumericParam(fovParam, context.bindings.values, statement.span);
              if (!value.ok) failParam(value.diagnostic, context.sourceId);
              fov = value.value;
            } else fov = directiveNumber(statement, 'scene.settings.fov', context);
            const live = fovParam === undefined ? undefined : context.bindings.live.get(fovParam);
            if (!Number.isFinite(fov) || (live?.min ?? fov) < 1 || (live?.max ?? fov) > 179)
              failAt(
                'LANG-E013',
                'Vertical field of view must be between 1 and 179 degrees',
                statement.span,
                context.sourceId,
              );
            break;
          }
          case 'fps': {
            const value = directiveNumber(statement, 'scene.settings.fps', context);
            if (!Number.isFinite(value) || value <= 0) {
              failAt(
                'LANG-E013',
                'Directive "fps" expects a positive number',
                statement.span,
                context.sourceId,
              );
            }
            fps = value;
            break;
          }
          case 'maxiter': {
            const value = directiveNumber(statement, 'scene.settings.maxiter', context);
            if (!Number.isFinite(value) || !Number.isInteger(value) || value <= 0) {
              failAt(
                'LANG-E013',
                'Directive "maxiter" expects a positive integer',
                statement.span,
                context.sourceId,
              );
            }
            maxiter = value;
            break;
          }
          case 'background':
            background = directiveBackground(statement, context);
            break;
          case 'hashsize': {
            const value = directiveNumber(statement, 'scene.settings.hashsize', context);
            if (!Number.isInteger(value)) {
              if (isParameterReference(statement.values[0])) {
                failAt(
                  'LANG-E013',
                  'Directive "hashsize" expects an integer',
                  statement.span,
                  context.sourceId,
                );
              }
              failIr('scene.settings.hashsize', 'Expected an integer');
            }
            hashsize = value;
            break;
          }
          case 'cellsize': {
            const value = directiveNumber(statement, 'scene.settings.cellsize', context);
            if (Number.isFinite(value) && value <= 0) {
              if (isParameterReference(statement.values[0])) {
                failAt(
                  'LANG-E013',
                  'Directive "cellsize" expects a positive number',
                  statement.span,
                  context.sourceId,
                );
              }
              failIr('scene.settings.cellsize', 'cellsize must be positive');
            }
            cellsize = value;
            break;
          }
          case 'center':
            directiveArity(statement.values, 0, 0, 'scene.settings.center');
            center = true;
            break;
          case 'normal':
            normal = directiveNormal(statement, context);
            break;
          case 'linerule':
            linerule = directiveIdentifier(statement, 'scene.settings.linerule');
            linerule = profiles.get(linerule) ?? linerule;
            break;
          case 'camerarule':
            camerarule = directiveIdentifier(statement, 'scene.settings.camerarule');
            break;
          case 'cameratarget':
            if (cameraTargetSeen) {
              failAt(
                'LANG-E011',
                'Duplicate cameratarget declaration',
                statement.span,
                context.sourceId,
              );
            }
            cameraTargetSeen = true;
            cameraTarget = directiveIdentifier(statement, 'scene.settings.cameraTarget');
            break;
          case 'lightrule':
            if (lightRuleSeen) {
              failAt(
                'LANG-E011',
                'Duplicate lightrule declaration',
                statement.span,
                context.sourceId,
              );
            }
            lightRuleSeen = true;
            lightRule = directiveIdentifier(statement, 'scene.settings.lightRule');
            break;
          case 'rigidchecks':
            rigidchecks = directiveEnum(
              statement,
              ['strict', 'relaxed'] as const,
              'scene.settings.rigidchecks',
            );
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
            uniforms.push(lowerUniform(statement, uniforms.length, context));
            break;
          default:
            failIr('scene.settings', `Unknown directive "${statement.name}"`);
        }
        break;
    }
  }

  const settings: Settings = {
    angleMode,
    startshape,
    minsize,
    duration,
    ...(fov === undefined ? {} : { fov }),
    ...(fovParam === undefined ? {} : { fovParam }),
    fps,
    maxiter,
    lightRule,
    cameraTarget,
    background,
    hashsize,
    cellsize,
    center,
    normal,
    linerule,
    camerarule,
    ...(rigidchecks === undefined ? {} : { rigidchecks }),
    evalmode,
    wrapmode,
    uniforms,
    isosurfaces,
  };

  const scene: SceneDef = {
    ...(solidOperations.length && { solidOperations }),
    ...(profileOperations.length && { profileOperations }),
    rules,
    selectors,
    settings,
    sources,
    ...(params.defs.length > 0 ? { paramValues: params.values } : {}),
  };

  return {
    document: { irVersion: IR_VERSION, scene },
    params: params.defs,
    presets,
  };
}

function namespaceConflict(message: string, span: Span, sourceId: number): never {
  return failAt('MOD-E004', message, span, sourceId);
}

function expandProgram(
  program: Program,
  sourceId: number,
  resolver: ModuleResolver | undefined,
  sources: SceneDef['sources'][number][],
  scopes: ModuleScope[],
  statements: UnitStatement[],
  active: Set<string>,
  resolved: Set<string>,
): void {
  const scope = scopes[sourceId];
  if (!scope) failIr('scene.sources', 'Missing module scope');
  for (const statement of program.statements) {
    if (statement.kind !== 'import') {
      scope.declare(statement);
      statements.push({ statement, sourceId });
      continue;
    }
    const spec = statement.spec;
    if (active.has(spec)) {
      failAt('MOD-E002', `Import cycle through "${spec}"`, statement.span, sourceId);
    }
    if (resolved.has(spec)) {
      failAt('MOD-E003', `Duplicate module "${spec}"`, statement.span, sourceId);
    }
    if (resolver === undefined) {
      failAt('MOD-E001', `No resolver for module "${spec}"`, statement.span, sourceId);
    }
    let moduleSource: string | undefined;
    try {
      moduleSource = resolver.resolve(spec);
    } catch {
      failAt('MOD-E001', `Unable to resolve module "${spec}"`, statement.span, sourceId);
    }
    if (typeof moduleSource !== 'string') {
      failAt('MOD-E001', `Unable to resolve module "${spec}"`, statement.span, sourceId);
    }

    const importedId = sources.length;
    scopes.push(
      statement.alias
        ? scope.child(statement.alias, statement.span, sourceId, namespaceConflict)
        : scope,
    );
    sources.push({
      id: importedId,
      uri: spec,
      length: moduleSource.length,
      hash: null,
    });
    const parsed = parse(moduleSource);
    if (!parsed.ok) {
      const diagnostic = parsed.diagnostics[0];
      if (diagnostic === undefined) {
        failAt('LANG-E014', 'Invalid module source', statement.span, sourceId);
      }
      failAt(diagnostic.code, diagnostic.message, diagnostic.span, importedId);
    }

    active.add(spec);
    try {
      expandProgram(
        parsed.ast,
        importedId,
        resolver,
        sources,
        scopes,
        statements,
        active,
        resolved,
      );
    } finally {
      active.delete(spec);
    }
    resolved.add(spec);
  }
}

function collectParams(
  statements: readonly UnitStatement[],
  supplied: Readonly<Record<string, ParamValue>> | undefined,
  sources: SceneDef['sources'],
  resolver: ModuleResolver | undefined,
  scopes: readonly ModuleScope[],
): {
  readonly defs: readonly ParamDef[];
  readonly values: Readonly<Record<string, ParamValue>>;
} {
  const defs: ParamDef[] = [];
  const seen = new Set<string>();
  for (const { statement, sourceId } of statements) {
    if (statement.kind !== 'param') continue;
    const checked = validateParamDeclaration(statement);
    if (!checked.ok) failParam(checked.diagnostic, sourceId);
    if (seen.has(statement.name)) {
      failAt('PARAM-E001', `Duplicate parameter "${statement.name}"`, statement.span, sourceId);
    }
    seen.add(statement.name);
    defs.push({
      ...checked.value,
      source: toSourceRef(statement.span, sourceId),
    });
  }

  // Validate each module in isolation before applying caller overrides to
  // the flat namespace. A parent cannot configure a nested import's values.
  if (resolver?.resolveParams) {
    const groups = new Map<number, ParamDef[]>();
    for (const def of defs) {
      const id = def.source?.sourceId;
      if (!id) continue;
      let group = groups.get(id);
      if (!group) {
        group = [];
        groups.set(id, group);
      }
      group.push(def);
    }
    const defaults = new Map<string, ParamValue>();
    for (const { id, uri } of sources) {
      if (id === 0 || uri === null) continue;
      let settings: Readonly<Record<string, ParamValue>> | undefined;
      try {
        settings = resolver.resolveParams(uri);
        if (settings === undefined) continue;
        if (!settings || typeof settings !== 'object' || Array.isArray(settings)) throw Error();
        const prefix = scopes[id]?.prefix ?? '';
        settings = Object.fromEntries(
          Object.entries(settings).map(([name, value]) => [prefix + name, value]),
        );
      } catch {
        throw new LowerFailure({
          code: 'MOD-E001',
          sourceId: id,
          message: `Unable to resolve parameters for module "${uri}"`,
        });
      }
      const checked = bindParams(groups.get(id) ?? [], settings);
      if (!checked.ok)
        throw new LowerFailure({
          code: checked.diagnostic.code,
          sourceId: id,
          message: `Module "${uri}": ${checked.diagnostic.message}`,
        });
      for (const [name, value] of Object.entries(checked.value.values)) defaults.set(name, value);
    }
    for (const [i, def] of defs.entries()) {
      const value = defaults.get(def.name);
      if (value !== undefined) defs[i] = { ...def, defaultValue: value };
    }
  }
  const bound = bindParams(defs, supplied);
  if (!bound.ok) {
    const diagnostic = bound.diagnostic;
    throw new LowerFailure({
      code: diagnostic.code,
      message: diagnostic.message,
    });
  }
  return { defs: bound.value.defs, values: bound.value.values };
}

function collectPresets(
  statements: readonly UnitStatement[],
  defs: readonly ParamDef[],
): readonly PresetDef[] {
  const declarations: {
    readonly declaration: AstPreset;
    readonly sourceId: number;
  }[] = [];
  for (const { statement, sourceId } of statements) {
    if (statement.kind === 'preset') declarations.push({ declaration: statement, sourceId });
  }
  const checked = validatePresets(
    declarations.map((entry) => entry.declaration),
    defs,
  );
  if (!checked.ok) {
    const index = checked.diagnostic.index;
    const entry = index === undefined ? declarations[0] : declarations[index];
    failParam(checked.diagnostic, entry?.sourceId ?? 0);
  }
  return checked.value.map((preset, index) => {
    const entry = declarations[index];
    return entry === undefined
      ? preset
      : {
          ...preset,
          source: toSourceRef(entry.declaration.span, entry.sourceId),
        };
  });
}

function lowerRule(rule: AstRule, context: LowerContext): IrRule {
  let weight = rule.weight;
  if (rule.weightParam !== undefined) {
    const resolved = constantParam(rule.weightParam, context.bindings, rule.span);
    if (!resolved.ok) failParam(resolved.diagnostic, context.sourceId);
    weight = resolved.value;
  }
  let fps = rule.fps;
  if (rule.fpsParam !== undefined) {
    const resolved = constantParam(rule.fpsParam, context.bindings, rule.span);
    if (!resolved.ok) failParam(resolved.diagnostic, context.sourceId);
    fps = resolved.value;
  }
  if (fps !== null && (!Number.isFinite(fps) || fps <= 0)) {
    failAt('LANG-E013', 'Rule fps must be a positive number', rule.span, context.sourceId);
  }
  return {
    kind: 'rule',
    name: rule.name,
    ...(rule.cyclic && { cyclic: rule.cyclic }),
    ...(rule.splineTimes === undefined ? {} : { splineTimes: rule.splineTimes }),
    ...(rule.shared && { shared: rule.shared }),
    ...(rule.animationMode === undefined ? {} : { animationMode: rule.animationMode }),
    weight,
    iterators: rule.iterators.map((iterator) => ({
      name: iterator.name,
      mode: iterator.mode,
      ...(iterator.projection && { projection: iterator.projection }),
      ...(iterator.intervals && { intervals: lowerIntervals(iterator.intervals, context) }),
      ...(iterator.component ? { component: iterator.component } : {}),
      ...(iterator.inverse ? { inverse: true } : {}),
      ...(iterator.connections
        ? {
            connections: iterator.connections.map((link) => {
              const guide = {
                name: link.name,
                ...(link.intervals && { intervals: lowerIntervals(link.intervals, context) }),
                ...(link.component && { component: link.component }),
                ...(link.inverse && { inverse: true }),
              };
              let radius = link.radius;
              if (radius === undefined) return guide;
              if (typeof radius === 'string') {
                const resolved = constantParam(radius, context.bindings, link.span);
                if (!resolved.ok) failParam(resolved.diagnostic, context.sourceId);
                radius = resolved.value;
              }
              if (!Number.isFinite(radius) || radius < 0)
                failAt(
                  'LANG-E013',
                  'Connection radius must be finite and nonnegative',
                  link.span,
                  context.sourceId,
                );
              return { ...guide, radius };
            }),
          }
        : {}),
    })),
    fps,
    body: lowerShape(rule.body, context),
    source: toSourceRef(rule.span, context.sourceId),
  };
}

function lowerSelector(selector: AstSelector, context: LowerContext): IrSelector {
  return {
    kind: 'selector',
    name: selector.name,
    strategy: selector.strategy,
    arg: selector.arg,
    source: toSourceRef(selector.span, context.sourceId),
  };
}

function lowerShape(shape: AstShape, context: LowerContext): IrShape {
  return {
    kind: 'shape',
    items: shape.items.map((item) => lowerShapeItem(item, context)),
    source: toSourceRef(shape.span, context.sourceId),
  };
}

function numericArgument(
  v: NumberLiteral | ParamReference,
  params: NumericBindings,
  sourceId: number,
): number {
  if (v.kind === 'number') return v.value;
  const r = constantParam(v.name, params, v.span);
  if (!r.ok) failParam(r.diagnostic, sourceId);
  return r.value;
}

function lowerIntervals(
  arg: NumberLiteral | ParamReference,
  context: Pick<LowerContext, 'bindings' | 'sourceId'>,
): number {
  const count = numericArgument(arg, context.bindings, context.sourceId);
  if (!validIntervals(count))
    failAt(
      'LANG-E013',
      'Resampling requires a positive safe integer interval count',
      arg.span,
      context.sourceId,
    );
  return count;
}

function lowerBezier(
  args: NonNullable<AstCommand['bezier']>,
  context: LowerContext,
): NonNullable<CommandInvocation['bezier']> {
  const values = args.map((v) => numericArgument(v, context.bindings, context.sourceId));
  const [x1, y1, x2, y2, x3, y3, n = 16] = values;
  if (
    x1 === undefined ||
    y1 === undefined ||
    x2 === undefined ||
    y2 === undefined ||
    x3 === undefined ||
    y3 === undefined ||
    args.length > 7
  )
    failIr('bezier', 'Expected six coordinates and an optional segment count');
  if (!validBezierSegments(n))
    failAt('LANG-E013', 'BEZIERTO needs 1 to 256 whole segments', args[6]?.span, context.sourceId);
  return [x1, y1, x2, y2, x3, y3, n];
}

const materialKeys: Record<string, string> = {
  basecolor: 'baseColor',
  uvscale: 'uvScale',
  uvoffset: 'uvOffset',
  wrap: 'textureWrap',
  filter: 'textureFilter',
};
function materialPatch(item: Material, params: NumericBindings, sourceId: number): MaterialPatch {
  const patch: Record<string, unknown> = {};
  let displacement: Record<string, unknown> | undefined;
  for (const property of item.properties) {
    const { name } = property;
    if (!Object.hasOwn(MATERIAL_PROPERTIES, name))
      failAt('MAT-E001', 'Unknown material property', property.span, sourceId);
    const values = property.values.map((v) => numericArgument(v, params, sourceId));
    const value =
      MATERIAL_PROPERTIES[name as keyof typeof MATERIAL_PROPERTIES] === 0
        ? property.text
        : values.length === 1
          ? values[0]
          : values;
    if (Object.hasOwn(DISPLACEMENT_PROPERTIES, name)) {
      displacement ??= {};
      displacement[name === 'displacement' ? 'image' : name] = value;
    } else {
      patch[materialKeys[name] ?? name] = value;
    }
  }
  if (displacement) patch.displacement = displacement;
  try {
    return validateMaterialPatch(patch);
  } catch (error) {
    failAt(
      'MAT-E002',
      error instanceof Error ? error.message : 'Invalid material',
      item.span,
      sourceId,
    );
  }
}

function collectMaterials(statements: readonly UnitStatement[], values: NumericBindings) {
  type Entry = { declaration: MaterialDeclaration; sourceId: number };
  const names = new Map<string, Entry>();
  for (const { statement, sourceId } of statements) {
    if (statement.kind !== 'materialDeclaration') continue;
    if (names.has(statement.name))
      failAt('MAT-E005', `Duplicate material "${statement.name}"`, statement.nameSpan, sourceId);
    names.set(statement.name, { declaration: statement, sourceId });
  }

  // Follow unresolved parents, then compose from the oldest ancestor down.
  // Cache only explicit properties so color and IOR defaults stay live.
  const resolved = new Map<string, MaterialPatch>();
  for (const entry of names.values()) {
    if (resolved.has(entry.declaration.name)) continue;
    const chain = [entry];
    const visiting = new Set([entry.declaration.name]);
    let current = entry;
    while (current.declaration.parent) {
      const parent = current.declaration.parent;
      if (resolved.has(parent.value)) break;
      if (visiting.has(parent.value))
        failAt(
          'MAT-E005',
          `Material inheritance cycle through "${parent.value}"`,
          parent.span,
          current.sourceId,
        );
      const next = names.get(parent.value);
      if (!next)
        failAt('MAT-E005', `Unknown material "${parent.value}"`, parent.span, current.sourceId);
      visiting.add(parent.value);
      chain.push(next);
      current = next;
    }
    for (const { declaration, sourceId } of chain.reverse()) {
      const parent = declaration.parent && resolved.get(declaration.parent.value);
      const local = materialPatch(declaration.body, values, sourceId);
      resolved.set(declaration.name, mergeMaterials(parent, local));
    }
  }
  return resolved;
}

function lowerShapeItem(item: AstShapeItem, context: LowerContext): IrShapeItem {
  if (item.kind === 'material') {
    const ref = item.reference;
    const base = ref && context.materials.get(ref.value);
    if (ref && !base)
      failAt('MAT-E005', `Unknown material "${ref.value}"`, ref.span, context.sourceId);
    const local = materialPatch(item, context.bindings, context.sourceId);
    return {
      kind: 'command',
      name: 'MATERIAL',
      body: null,
      material: base ? mergeMaterials(base, local) : local,
      source: toSourceRef(item.span, context.sourceId),
    };
  }
  if (item.kind === 'transform') {
    return lowerTransform(item, context);
  }
  if (item.kind === 'repeat') {
    return lowerRepeat(item, context);
  }
  const command: AstCommand = item;
  return {
    kind: 'command',
    name: command.name,
    ...(command.anchor !== undefined && { anchor: command.anchor }),
    ...(command.sample && {
      sample: {
        offset: numericArgument(command.sample.offset, context.bindings, context.sourceId),
        reverse: command.sample.reverse,
      },
    }),
    ...(command.continuation === undefined ? {} : { continuation: command.continuation }),
    body: command.body === null ? null : lowerShape(command.body, context),
    ...(command.profile === undefined
      ? {}
      : { profile: context.profiles.get(command.profile) ?? command.profile }),
    ...(command.mesh === undefined ? {} : { mesh: command.mesh }),
    ...(command.glyphs === undefined ? {} : { glyphs: command.glyphs }),
    ...(command.bezier === undefined ? {} : { bezier: lowerBezier(command.bezier, context) }),
    ...(command.bevel === undefined ? {} : { bevel: command.bevel }),
    ...(command.rails === undefined ? {} : { rails: command.rails }),
    ...(command.uvrect === undefined ? {} : { uvrect: command.uvrect }),
    source: toSourceRef(command.span, context.sourceId),
  };
}

function lowerTransform(
  transform: AstTransform,
  context: LowerContext,
  increment = false,
): IrTransform {
  let live: ScalarTransform['live'];
  let value = transform.value;
  if (transform.param !== undefined) {
    const def = context.bindings.live.get(transform.param);
    if (transform.key === 'q' || def?.type === 'quaternion') {
      const rotation = context.bindings.values[transform.param];
      if (rotation === undefined)
        failAt(
          'PARAM-E003',
          `Unknown parameter "${transform.param}"`,
          transform.span,
          context.sourceId,
        );
      if (
        increment ||
        transform.key !== 'q' ||
        def?.type !== 'quaternion' ||
        typeof rotation !== 'object'
      )
        failAt(
          'PARAM-E005',
          'Expected q followed by a live quaternion parameter',
          transform.span,
          context.sourceId,
        );
      return {
        kind: 'transform',
        key: 'q',
        unit: null,
        value: rotation,
        live: { name: def.name },
        source: toSourceRef(transform.span, context.sourceId),
      };
    }
    if (def && def.min !== null && def.max !== null) {
      const angleMode = ROTATION_KEYS.has(transform.key)
        ? (transform.unit ?? transform.paramAngleMode ?? 'degrees')
        : null;
      if (
        increment ||
        (angleMode === null
          ? !['x', 'y', 'z'].includes(transform.key)
          : !validLiveAngle(angleMode, def.min, def.max))
      )
        failAt(
          'PARAM-E005',
          `Unsupported live transform for "${def.name}"`,
          transform.span,
          context.sourceId,
        );
      live = { name: def.name, min: def.min, max: def.max, angleMode };
    }
    const resolved = resolveNumericParam(transform.param, context.bindings.values, transform.span);
    if (!resolved.ok) failParam(resolved.diagnostic, context.sourceId);
    value = ROTATION_KEYS.has(transform.key)
      ? toRadians(resolved.value, transform.unit, transform.paramAngleMode ?? 'degrees')
      : resolved.value;
  }
  return {
    kind: 'transform',
    key: transform.key,
    ...(live && { live }),
    value,
    unit: transform.unit,
    source: toSourceRef(transform.span, context.sourceId),
  };
}

function lowerRepeat(repeat: AstRepeat, context: LowerContext): IrRepeat {
  const total = resolveRepeatNumber(
    repeat.total,
    repeat.totalParam,
    'repeat total',
    repeat.span,
    context,
  );
  const rawCount =
    repeat.count === null && repeat.countParam === undefined
      ? null
      : resolveRepeatNumber(repeat.count, repeat.countParam, 'repeat count', repeat.span, context);
  const roundedTotal = Math.round(total);
  const roundedCount = rawCount === null ? roundedTotal : Math.round(rawCount);
  if (!Number.isFinite(roundedTotal) || roundedTotal < 1) {
    failAt('IR-E002', 'Repeat total must be at least 1', repeat.span, context.sourceId);
  }
  if (!Number.isFinite(roundedCount) || roundedCount < 0) {
    failAt('IR-E002', 'Repeat count must be non-negative', repeat.span, context.sourceId);
  }
  return {
    kind: 'repeat',
    iterations: roundedCount,
    ...(repeat.continuation === undefined ? {} : { continuation: repeat.continuation }),
    total: roundedTotal,
    includeZero: repeat.includeZero,
    transforms: repeat.transforms.map((transform) => lowerTransform(transform, context, true)),
    body: lowerShape(repeat.body, context),
    source: toSourceRef(repeat.span, context.sourceId),
  };
}

function resolveRepeatNumber(
  value: number | null,
  param: string | undefined,
  label: string,
  span: Span,
  context: LowerContext,
): number {
  if (param !== undefined) {
    const resolved = constantParam(param, context.bindings, span);
    if (!resolved.ok) failParam(resolved.diagnostic, context.sourceId);
    return resolved.value;
  }
  if (value === null) {
    if (label === 'repeat total') return 1;
    failIr(label, 'Repeat count is required');
  }
  if (!Number.isFinite(value)) {
    failAt('IR-E003', 'Expected a finite number', span, context.sourceId);
  }
  return value;
}

function lowerUniform(directive: Directive, index: number, context: LowerContext): UniformDef {
  const path = `scene.settings.uniforms[${index}]`;
  const first = directive.values[0];
  if (first === undefined || (first.kind !== 'identifier' && first.kind !== 'arrayref')) {
    failIr(path, 'Uniform requires a name or name[index]');
  }

  const numbers: number[] = [];
  for (const value of directive.values.slice(1)) {
    numbers.push(numericDirectiveValue(value, `${path}.values`, context));
  }
  if (numbers.length === 0) {
    failIr(`${path}.values`, 'Uniform requires at least one numeric value');
  }

  return {
    name: first.kind === 'arrayref' ? first.name : first.value,
    index: first.kind === 'arrayref' ? first.index : null,
    values: numbers,
    source: toSourceRef(directive.span, context.sourceId),
  };
}

function lowerIsosurface(isosurface: Isosurface, context: LowerContext): IsosurfaceDef {
  return {
    kind: 'isosurface',
    name: isosurface.name,
    properties: isosurface.properties.map(lowerIsoProperty),
    source: toSourceRef(isosurface.span, context.sourceId),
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
    failIr(path, `Expected ${min}..${max} directive value(s)`);
  }
}

function directiveIdentifier(directive: Directive, path: string): string {
  directiveArity(directive.values, 1, 1, path);
  const value = directive.values[0];
  if (value?.kind !== 'identifier') {
    failIr(path, 'Expected an identifier directive value');
  }
  return value.value;
}

function directiveNumber(directive: Directive, path: string, context: LowerContext): number {
  directiveArity(directive.values, 1, 1, path);
  const value = directive.values[0];
  if (value === undefined) failIr(path, 'Expected a numeric directive value');
  return numericDirectiveValue(value, path, context);
}

function isParameterReference(value: DirectiveValue | undefined): boolean {
  return value?.kind === 'paramref';
}

function numericDirectiveValue(value: DirectiveValue, path: string, context: LowerContext): number {
  if (value.kind === 'number') return value.value;
  if (value.kind === 'paramref') {
    const resolved = constantParam(value.name, context.bindings, value.span);
    if (!resolved.ok) failParam(resolved.diagnostic, context.sourceId);
    return resolved.value;
  }
  failIr(path, 'Expected a numeric directive value');
}

function directiveBackground(directive: Directive, context: LowerContext): Vec4 {
  const path = 'scene.settings.background';
  directiveArity(directive.values, 3, 4, path);
  const numbers = directive.values.map((value, index) =>
    numericDirectiveValue(value, `${path}[${index}]`, context),
  );
  const [red = 0, green = 0, blue = 0, alpha = 1] = numbers;
  return [red, green, blue, alpha];
}

function directiveNormal(directive: Directive, context: LowerContext): Vec3 {
  const path = 'scene.settings.normal';
  directiveArity(directive.values, 3, 3, path);
  const [x, y, z] = directive.values.map((value, index) =>
    numericDirectiveValue(value, `${path}[${index}]`, context),
  );
  return [x ?? 0, y ?? 0, z ?? 0];
}

function directiveEnum<T extends string>(
  directive: Directive,
  allowed: readonly T[],
  path: string,
): T {
  const value = directiveIdentifier(directive, path);
  if (!allowed.includes(value as T)) {
    failIr(path, `Expected one of ${allowed.join(', ')}`);
  }
  return value as T;
}

function toSourceRef(span: Span, sourceId: number): SourceRef {
  return {
    sourceId,
    start: span.start,
    end: span.end,
    line: span.line,
    column: span.column,
  };
}
