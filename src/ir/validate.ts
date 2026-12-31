import { validLiveAngle } from '../language/units.js';
import { validateMaterialPatch } from '../materials/index.js';
import { validBezierSegments } from './bezier.js';
import { validIntervals } from './intervals.js';
import { validPolygonStarts } from './polygons.js';
import { validateShared } from './shared.js';
import {
  type CommandStream,
  type Document,
  IR_VERSION,
  type LineProfileContour,
  MAX_PROFILE_DEPTH,
  PROFILE_OPERATORS,
  type SceneDef,
  TRACK_COMPONENTS,
  type Vec3,
  type Vec4,
} from './types.js';

export interface IrDiagnostic {
  readonly code: string;
  readonly message: string;
  readonly path: string;
}

export type IrResult<T> =
  | { readonly ok: true; readonly value: T; readonly diagnostics: readonly [] }
  | {
      readonly ok: false;
      readonly value: null;
      readonly diagnostics: readonly IrDiagnostic[];
    };

class ValidationFailure extends Error {
  readonly diagnostic: IrDiagnostic;

  constructor(diagnostic: IrDiagnostic) {
    super(diagnostic.message);
    this.name = 'ValidationFailure';
    this.diagnostic = diagnostic;
  }
}

function fail(code: string, path: string, message: string): never {
  throw new ValidationFailure({ code, path, message });
}

export function validateDocument(value: unknown): IrResult<Document> {
  try {
    const document = asRecord(value, '$');
    validateVersion(document);
    validateScene(document.scene, 'scene');
    return { ok: true, value: value as Document, diagnostics: [] };
  } catch (error) {
    return toResult(error);
  }
}

export function parseDocument(json: string): IrResult<Document> {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return invalidJson();
  }
  return validateDocument(value);
}

export function validateCommandStream(value: unknown): IrResult<CommandStream> {
  try {
    const document = asRecord(value, '$');
    validateVersion(document);
    if (document.lineProfile !== undefined) {
      validateLineProfile(document.lineProfile, 'lineProfile');
    }
    const profileNames = validateLineProfiles(document.lineProfiles, 'lineProfiles');
    const sources = new Set<string>();
    for (const entry of asArray(
      document.solidSources === undefined ? [] : document.solidSources,
      'solidSources',
    )) {
      const r = asRecord(entry, 'solidSources');
      const name = asString(r.name, 'solidSources.name');
      const stream = asRecord(r.stream, 'solidSources.stream');
      if (
        !name ||
        sources.has(name) ||
        stream.solidSources !== undefined ||
        stream.solidOperations !== undefined ||
        !validateCommandStream(stream).ok
      )
        fail('IR-E002', 'solidSources', 'Invalid solid source stream');
      sources.add(name);
    }
    const graph = solidGraph(document.solidOperations, sources, 'solidOperations');
    asArray(document.commands, 'commands').forEach((command, index) => {
      validateCommand(command, `commands[${index}]`, profileNames);
      const item = asRecord(command, 'commands');
      if (item.kind === 'solid' && !graph.names.has(asString(item.name, 'commands.name')))
        fail('IR-E002', `commands[${index}]`, 'Unknown solid binding');
    });
    if (document.lights !== undefined) {
      asArray(document.lights, 'lights').forEach((light, index) => {
        validateLight(light, `lights[${index}]`);
      });
    }
    if (document.camera !== undefined) {
      validateCameraPose(document.camera, 'camera');
    }
    return { ok: true, value: value as CommandStream, diagnostics: [] };
  } catch (error) {
    return toResult(error);
  }
}

function validateLineProfiles(value: unknown, path: string): Set<string> {
  const names = new Set<string>();
  if (value === undefined) return names;
  const profiles = asRecord(value, path);
  for (const [name, profile] of Object.entries(profiles)) {
    if (name.length === 0) {
      fail('IR-E002', `${path}.${name}`, 'Line profile names must be non-empty');
    }
    validateLineProfile(profile, `${path}.${name}`);
    names.add(name);
  }
  return names;
}

export function parseCommandStream(json: string): IrResult<CommandStream> {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return invalidJson();
  }
  return validateCommandStream(value);
}

function invalidJson<T>(): IrResult<T> {
  return {
    ok: false,
    value: null,
    diagnostics: [{ code: 'IR-E002', message: 'Invalid JSON', path: '$' }],
  };
}

function toResult<T>(error: unknown): IrResult<T> {
  if (error instanceof ValidationFailure) {
    return { ok: false, value: null, diagnostics: [error.diagnostic] };
  }
  throw error;
}

function validateVersion(record: Record<string, unknown>): void {
  const version = record.irVersion;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    fail('IR-E002', 'irVersion', 'irVersion must be an integer');
  }
  if (version !== IR_VERSION) {
    fail('IR-E001', 'irVersion', `Unsupported irVersion ${version}`);
  }
}

function solidGraph(value: unknown, rules: Set<string>, path: string) {
  const names = new Set<string>();
  const sources = new Set<string>();
  const depths = new Map<string, number>();
  if (value !== undefined)
    for (const [i, item] of asArray(value, path).entries()) {
      const at = `${path}[${i}]`;
      const r = asRecord(item, at);
      const name = asString(r.name, at);
      validateEnum(r.op, ['solid', 'union', 'intersect', 'difference'], at);
      const args = asArray(r.operands, at);
      if (!name || rules.has(name) || names.has(name) || args.length !== (r.op === 'solid' ? 1 : 2))
        fail('IR-E002', at, 'Invalid solid binding');
      let depth = 0;
      for (const arg of args) {
        const child = asString(arg, at);
        if (rules.has(child)) sources.add(child);
        else if (!names.has(child)) fail('IR-E002', at, 'Unresolved solid dependency');
        depth = Math.max(depth, depths.get(child) ?? 0);
      }
      if (r.op !== 'solid') depth++;
      if (depth > MAX_PROFILE_DEPTH) fail('IR-E002', at, 'Boolean solid depth limit exceeded');
      depths.set(name, depth);
      names.add(name);
    }
  return { names, sources };
}

function validateScene(value: unknown, path: string): void {
  const scene = asRecord(value, path);
  const sources = validateSourceTable(scene.sources, `${path}.sources`);

  asArray(scene.rules, `${path}.rules`).forEach((rule, index) => {
    validateRule(rule, `${path}.rules[${index}]`, sources);
  });
  asArray(scene.selectors, `${path}.selectors`).forEach((selector, index) => {
    validateSelector(selector, `${path}.selectors[${index}]`, sources);
  });
  validateSettings(scene.settings, `${path}.settings`, sources);
  if (scene.profileOperations !== undefined) {
    const depths = new Map<string, number>();
    for (const rule of asArray(scene.rules, path))
      depths.set(asString(asRecord(rule, path).name, path), 0);
    for (const [i, item] of asArray(scene.profileOperations, path).entries()) {
      const at = `${path}.profileOperations[${i}]`;
      const record = asRecord(item, at);
      const name = asString(record.name, at);
      validateEnum(record.op, PROFILE_OPERATORS, at);
      const operands = asArray(record.operands, at);
      if (!name || depths.has(name) || operands.length < 2)
        fail('IR-E002', at, 'Expected a new profile name and two or more operands');
      let depth = 1;
      for (const operand of operands) {
        const child = depths.get(asString(operand, at));
        if (child === undefined) fail('IR-E002', at, 'Unresolved profile dependency');
        depth = Math.max(depth, child + 1);
      }
      if (depth > MAX_PROFILE_DEPTH) fail('IR-E002', at, 'Boolean profile depth limit exceeded');
      depths.set(name, depth);
    }
  }
  let solidNames: ReadonlySet<string> | undefined;
  if (scene.solidOperations !== undefined) {
    const definition = scene as unknown as SceneDef;
    const graph = solidGraph(
      scene.solidOperations,
      new Set(definition.rules.map((r) => r.name)),
      `${path}.solidOperations`,
    );
    for (const r of [
      ...(definition.profileOperations ?? []),
      ...definition.settings.isosurfaces,
      ...definition.selectors,
    ])
      if (graph.names.has(r.name)) fail('IR-E002', path, 'Conflicting solid name');
    solidNames = graph.names;
    const { linerule, lightRule, camerarule, cameraTarget } = definition.settings;
    for (const name of [linerule, lightRule, camerarule, cameraTarget])
      if (name && solidNames.has(name)) fail('IR-E002', path, 'Solid used outside geometry');
    for (const rule of definition.rules)
      for (const iterator of rule.iterators)
        if (
          solidNames.has(iterator.name) ||
          iterator.connections?.some((link) => graph.names.has(link.name))
        )
          fail('IR-E002', path, 'Solid used as a track');
    validateShared(
      definition,
      (_, message) => fail('IR-E002', `${path}.solidOperations`, message),
      graph.sources,
    );
  }
  validateProfileEligibility(scene, `${path}.rules`, solidNames);
  validateShared(scene as unknown as SceneDef, (index, message) =>
    fail('IR-E006', `${path}.rules[${index}].shared`, message),
  );

  if (scene.paramValues !== undefined) {
    validateParamValues(scene.paramValues, `${path}.paramValues`);
  }
}

function validateParamValues(value: unknown, path: string): void {
  const record = asRecord(value, path);
  for (const [key, entry] of Object.entries(record)) {
    if (Array.isArray(entry)) {
      validateRotation(entry, `${path}.${key}`);
      continue;
    }
    if (typeof entry === 'number') {
      asFiniteNumber(entry, `${path}.${key}`);
      continue;
    }
    if (typeof entry !== 'boolean' && typeof entry !== 'string') {
      fail('IR-E002', `${path}.${key}`, 'Expected a scalar parameter or a unit quaternion');
    }
  }
}

function validateTrackInput(record: Record<string, unknown>, path: string): void {
  const name = asString(record.name, `${path}.name`);
  if (record.intervals !== undefined && (!name || !validIntervals(record.intervals)))
    fail('IR-E002', path, 'Expected a named track and positive safe integer interval count');
  if (record.component !== undefined) {
    validateEnum(record.component, TRACK_COMPONENTS, `${path}.component`);
    if (!name) fail('IR-E002', `${path}.name`, 'Expected a track name');
  }
  if (record.inverse !== undefined) asBoolean(record.inverse, `${path}.inverse`);
}

function validateRule(value: unknown, path: string, sources: Map<number, number>): void {
  const rule = asRecord(value, path);
  if (
    rule.name === 'MATERIAL' ||
    (typeof rule.name === 'string' && rule.name.toUpperCase() === 'MATERIAL')
  )
    fail('MAT-E001', `${path}.name`, 'MATERIAL is reserved');
  requireKind(rule, ['rule'], path);
  if (['BALL', 'MESH'].includes(asString(rule.name, `${path}.name`).toUpperCase()))
    fail('IR-E002', `${path}.name`, 'Name is a built-in drawable');
  if (rule.cyclic !== undefined && rule.cyclic !== true)
    fail('IR-E002', `${path}.cyclic`, 'Expected true');
  if (rule.animationMode !== undefined)
    validateEnum(rule.animationMode, ['rigid', 'dynamic'], `${path}.animationMode`);
  asFiniteNumber(rule.weight, `${path}.weight`);
  const iterators = asArray(rule.iterators, `${path}.iterators`);
  iterators.forEach((iterator, index) => {
    const iteratorPath = `${path}.iterators[${index}]`;
    const record = asRecord(iterator, iteratorPath);
    validateTrackInput(record, iteratorPath);
    if (record.projection !== undefined) {
      const field = `${iteratorPath}.projection`;
      const projection = asRecord(record.projection, field);
      if (
        record.mode !== 'iterate' ||
        iterators.length !== 1 ||
        !asString(projection.target, `${field}.target`)
      )
        fail('IR-E002', field, 'Expected one indexed iterator with a projection target');
      if (projection.alignNormal !== undefined && projection.alignNormal !== true)
        fail('IR-E002', `${field}.alignNormal`, 'Expected true or an omitted alignment flag');
      if (
        projection.direction !== undefined &&
        asVec3(projection.direction, `${field}.direction`).every((x) => x === 0)
      )
        fail('IR-E002', field, 'Expected a nonzero projection direction');
    }
    if (record.connections !== undefined) {
      const links = asArray(record.connections, `${iteratorPath}.connections`);
      if (!links.length)
        fail('IR-E002', `${iteratorPath}.connections`, 'Expected a nonempty connection list');
      for (const [index, entry] of links.entries()) {
        const path = `${iteratorPath}.connections[${index}]`;
        const link = asRecord(entry, path);
        validateTrackInput(link, path);
        if (!link.name) fail('IR-E002', `${path}.name`, 'Expected a guide name');
        if (link.radius !== undefined && asFiniteNumber(link.radius, `${path}.radius`) < 0)
          fail('IR-E002', `${path}.radius`, 'Expected a nonnegative radius');
      }
    }
    validateEnum(record.mode, ['attach', 'iterate'], `${iteratorPath}.mode`);
  });
  const fps = asNullableFiniteNumber(rule.fps, `${path}.fps`);
  if (fps !== null && fps <= 0) {
    fail('IR-E002', `${path}.fps`, 'Rule fps must be positive');
  }
  if (
    rule.shared !== undefined &&
    (rule.shared !== true ||
      rule.animationMode !== 'rigid' ||
      rule.weight !== 1 ||
      fps !== null ||
      rule.cyclic ||
      rule.splineTimes !== undefined ||
      asArray(rule.iterators, `${path}.iterators`).length)
  )
    fail('IR-E002', `${path}.shared`, 'Expected a single untimed shared rigid rule');
  validateShape(rule.body, `${path}.body`, sources);
  if (rule.splineTimes !== undefined) validateSpline(rule, path);
  validateOptionalSourceRef(rule.source, `${path}.source`, sources);
}

function validateSpline(rule: Record<string, unknown>, path: string): void {
  const times = asArray(rule.splineTimes, `${path}.splineTimes`);
  const items = asArray(asRecord(rule.body, path).items, path);
  if (
    times.length < 2 ||
    times.length !== items.length ||
    rule.weight !== 1 ||
    rule.animationMode !== undefined ||
    asArray(rule.iterators, path).length
  )
    fail('IR-E002', path, 'Invalid spline header or frame count');
  let previous = 0;
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    if (typeof t !== 'number' || !Number.isFinite(t) || (i === 0 ? t !== 0 : t <= previous))
      fail('IR-E002', `${path}.splineTimes[${i}]`, 'Expected increasing seconds from zero');
    previous = t;
    const keyPath = `${path}.body.items[${i}]`;
    const item = asRecord(items[i], keyPath);
    if (
      item.kind !== 'command' ||
      item.name !== 'FRAME' ||
      item.sample !== undefined ||
      item.profile !== undefined ||
      item.rails !== undefined ||
      item.continuation !== undefined ||
      asArray(asRecord(item.body, keyPath).items, keyPath).some(
        (t) => asRecord(t, keyPath).kind !== 'transform',
      )
    )
      fail('IR-E002', keyPath, 'Expected transform-only FRAME');
  }
}

function validateSelector(value: unknown, path: string, sources: Map<number, number>): void {
  const selector = asRecord(value, path);
  if (
    selector.name === 'MATERIAL' ||
    (typeof selector.name === 'string' && selector.name.toUpperCase() === 'MATERIAL')
  )
    fail('MAT-E001', `${path}.name`, 'MATERIAL is reserved');
  requireKind(selector, ['selector'], path);
  if (asString(selector.name, `${path}.name`).toUpperCase() === 'MESH')
    fail('IR-E002', `${path}.name`, 'MESH is reserved');
  asString(selector.strategy, `${path}.strategy`);
  asNullableString(selector.arg, `${path}.arg`);
  validateOptionalSourceRef(selector.source, `${path}.source`, sources);
}

function validateSettings(value: unknown, path: string, sources: Map<number, number>): void {
  const settings = asRecord(value, path);
  asString(settings.angleMode, `${path}.angleMode`);
  asNullableString(settings.startshape, `${path}.startshape`);
  asNullableFiniteNumber(settings.minsize, `${path}.minsize`);
  asNullableFiniteNumber(settings.duration, `${path}.duration`);
  if (settings.fov !== undefined) {
    const degrees = asFiniteNumber(settings.fov, `${path}.fov`);
    if (degrees < 1 || degrees > 179) fail('IR-E002', `${path}.fov`, 'Expected 1 to 179 degrees');
  }
  if (
    settings.fovParam !== undefined &&
    (!asString(settings.fovParam, `${path}.fovParam`) || settings.fov === undefined)
  )
    fail('IR-E002', `${path}.fovParam`, 'Expected a live name paired with fov');
  const fps = asNullableFiniteNumber(settings.fps, `${path}.fps`);
  if (fps !== null && fps <= 0) {
    fail('IR-E002', `${path}.fps`, 'fps must be positive');
  }
  const maxiter = asNullableInteger(settings.maxiter, `${path}.maxiter`);
  if (maxiter !== null && maxiter <= 0) {
    fail('IR-E002', `${path}.maxiter`, 'maxiter must be positive');
  }
  validateBackground(settings.background, `${path}.background`);
  asNullableInteger(settings.hashsize, `${path}.hashsize`);
  asNullableFiniteNumber(settings.cellsize, `${path}.cellsize`);
  asBoolean(settings.center, `${path}.center`);
  validateNormal(settings.normal, `${path}.normal`);
  asNullableString(settings.linerule, `${path}.linerule`);
  asNullableString(settings.camerarule, `${path}.camerarule`);
  asNullableString(settings.lightRule, `${path}.lightRule`);
  asNullableString(settings.cameraTarget, `${path}.cameraTarget`);
  if (settings.rigidchecks !== undefined) {
    validateEnum(settings.rigidchecks, ['strict', 'relaxed'], `${path}.rigidchecks`);
  }
  validateEnumOrNull(settings.evalmode, ['bfs', 'dfs'], `${path}.evalmode`);
  validateEnumOrNull(settings.wrapmode, ['none', 'repeat', 'clamp'], `${path}.wrapmode`);

  asArray(settings.uniforms, `${path}.uniforms`).forEach((uniform, index) => {
    validateUniform(uniform, `${path}.uniforms[${index}]`, sources);
  });
  asArray(settings.isosurfaces, `${path}.isosurfaces`).forEach((isosurface, index) => {
    validateIsosurface(isosurface, `${path}.isosurfaces[${index}]`, sources);
  });
}

function validateBackground(value: unknown, path: string): void {
  if (value === null) return;
  const length = asArray(value, path).length;
  if (length !== 3 && length !== 4) {
    fail('IR-E002', path, 'Background must have 3 or 4 numbers');
  }
  asArray(value, path).forEach((entry, index) => {
    asFiniteNumber(entry, `${path}[${index}]`);
  });
}

function validateNormal(value: unknown, path: string): void {
  if (value === null) return;
  asVec3(value, path);
}

function validateUniform(value: unknown, path: string, sources: Map<number, number>): void {
  const uniform = asRecord(value, path);
  asString(uniform.name, `${path}.name`);
  asNullableNonNegativeInteger(uniform.index, `${path}.index`);
  asArray(uniform.values, `${path}.values`).forEach((entry, index) => {
    asFiniteNumber(entry, `${path}.values[${index}]`);
  });
  validateOptionalSourceRef(uniform.source, `${path}.source`, sources);
}

function validateIsosurface(value: unknown, path: string, sources: Map<number, number>): void {
  const isosurface = asRecord(value, path);
  if (
    isosurface.name === 'MATERIAL' ||
    (typeof isosurface.name === 'string' && isosurface.name.toUpperCase() === 'MATERIAL')
  )
    fail('MAT-E001', `${path}.name`, 'MATERIAL is reserved');
  requireKind(isosurface, ['isosurface'], path);
  if (asString(isosurface.name, `${path}.name`).toUpperCase() === 'MESH')
    fail('IR-E002', `${path}.name`, 'MESH is reserved');
  asArray(isosurface.properties, `${path}.properties`).forEach((property, index) => {
    validateIsoProperty(property, `${path}.properties[${index}]`);
  });
  validateOptionalSourceRef(isosurface.source, `${path}.source`, sources);
}

function validateIsoProperty(value: unknown, path: string): void {
  const property = asRecord(value, path);
  const kind = requireKind(property, ['axis-range', 'function'], path);
  if (kind === 'axis-range') {
    validateEnum(property.axis, ['x', 'y', 'z', 'xyz'], `${path}.axis`);
    asFiniteNumber(property.min, `${path}.min`);
    asFiniteNumber(property.max, `${path}.max`);
    const resolution = asInteger(property.resolution, `${path}.resolution`);
    if (resolution <= 0) {
      fail('IR-E002', `${path}.resolution`, 'Resolution must be positive');
    }
    return;
  }
  validateExpression(property.expression, `${path}.expression`);
}

function validateExpression(value: unknown, path: string): void {
  const expression = asRecord(value, path);
  const kind = requireKind(expression, ['number', 'variable', 'unary', 'binary', 'call'], path);
  switch (kind) {
    case 'number':
      asFiniteNumber(expression.value, `${path}.value`);
      return;
    case 'variable':
      validateEnum(expression.name, ['x', 'y', 'z'], `${path}.name`);
      return;
    case 'unary':
      validateEnum(expression.operator, ['+', '-'], `${path}.operator`);
      validateExpression(expression.operand, `${path}.operand`);
      return;
    case 'binary':
      validateEnum(expression.operator, ['+', '-', '*', '/', '%', '^'], `${path}.operator`);
      validateExpression(expression.left, `${path}.left`);
      validateExpression(expression.right, `${path}.right`);
      return;
    case 'call':
      asString(expression.name, `${path}.name`);
      asArray(expression.args, `${path}.args`).forEach((argument, index) => {
        validateExpression(argument, `${path}.args[${index}]`);
      });
      return;
    default:
      return;
  }
}

function validateProfileEligibility(
  scene: Record<string, unknown>,
  path: string,
  solidNames?: ReadonlySet<string>,
): void {
  const ruleNames = new Set<string>();
  for (const rule of asArray(scene.rules, path)) {
    const record = asRecord(rule, path);
    ruleNames.add(asString(record.name, `${path}.name`));
  }
  const isoNames = new Set<string>();
  const settings = asRecord(scene.settings, 'scene.settings');
  for (const isosurface of asArray(settings.isosurfaces, 'scene.settings.isosurfaces')) {
    const record = asRecord(isosurface, 'scene.settings.isosurfaces');
    isoNames.add(asString(record.name, 'scene.settings.isosurfaces.name'));
  }
  const walk = (value: unknown, shapePath: string): void => {
    const shape = asRecord(value, shapePath);
    asArray(shape.items, `${shapePath}.items`).forEach((item, index) => {
      const itemPath = `${shapePath}.items[${index}]`;
      const record = asRecord(item, itemPath);
      if (record.kind === 'command') {
        const name = asString(record.name, `${itemPath}.name`);
        if (solidNames) {
          const rails = record.rails as { lower: string; upper: string } | undefined;
          if (
            (record.sample !== undefined && solidNames.has(name)) ||
            (typeof record.profile === 'string' && solidNames.has(record.profile)) ||
            (rails && (solidNames.has(rails.lower) || solidNames.has(rails.upper)))
          )
            fail('IR-E002', itemPath, 'Solid used as a profile or sampled rule');
        }
        if (record.sample !== undefined) {
          if (record.body !== null) walk(record.body, `${itemPath}.body`);
          return;
        }
        const glyphBuiltin =
          name.toUpperCase() === 'GLYPHS' && !ruleNames.has(name) && !isoNames.has(name);
        if (glyphBuiltin !== (record.glyphs !== undefined))
          fail('IR-E002', itemPath, 'GLYPHS metadata requires the built-in');
        for (const [builtin, field] of [
          ['RAILWARP', 'rails'],
          ['UVRECT', 'uvrect'],
          ['BEVEL', 'bevel'],
          ['BEZIERTO', 'bezier'],
        ] as const) {
          const active =
            name.toUpperCase() === builtin && !ruleNames.has(name) && !isoNames.has(name);
          if (active !== (record[field] !== undefined))
            fail('IR-E002', itemPath, 'Invalid profile command metadata owner');
        }
        if (record.profile !== undefined) {
          const profile = asString(record.profile, `${itemPath}.profile`);
          const eligible =
            profile.length > 0 &&
            !ruleNames.has(name) &&
            !isoNames.has(name) &&
            isProfileCommand(name);
          if (!eligible) {
            fail(
              'IR-E002',
              `${itemPath}.profile`,
              'Command profile selectors are only valid on the built-in LINETO or ALINETO',
            );
          }
        }
        if (record.body !== null) walk(record.body, `${itemPath}.body`);
      } else if (record.kind === 'repeat') {
        walk(record.body, `${itemPath}.body`);
      }
    });
  };
  for (const rule of asArray(scene.rules, path)) {
    const record = asRecord(rule, path);
    walk(record.body, `${path}.body`);
  }
}

function validateShape(value: unknown, path: string, sources: Map<number, number>): void {
  const shape = asRecord(value, path);
  requireKind(shape, ['shape'], path);
  asArray(shape.items, `${path}.items`).forEach((item, index) => {
    const itemPath = `${path}.items[${index}]`;
    const record = asRecord(item, itemPath);
    const kind = requireKind(record, ['transform', 'repeat', 'command'], itemPath);
    if (
      record.continuation !== undefined &&
      (typeof record.continuation !== 'boolean' ||
        kind === 'transform' ||
        (typeof record.name === 'string' && record.name.toUpperCase() === 'MATERIAL'))
    )
      fail('IR-E002', itemPath, 'Invalid continuation flag');
    if (kind === 'transform') {
      validateTransform(record, itemPath, sources);
    } else if (kind === 'repeat') {
      validateRepeat(record, itemPath, sources);
    } else {
      validateCommandInvocation(record, itemPath, sources);
    }
  });
  validateOptionalSourceRef(shape.source, `${path}.source`, sources);
}

function validateRotation(value: unknown, path: string): void {
  if (Math.abs(Math.hypot(...asVec4(value, path)) - 1) > 1e-12)
    fail('IR-E002', path, 'Expected a unit quaternion');
}

function validateTransform(
  value: Record<string, unknown>,
  path: string,
  sources: Map<number, number>,
): void {
  if (value.continuation !== undefined)
    fail('IR-E002', path, 'Transform cannot carry continuation');
  const key = asString(value.key, `${path}.key`);
  const unit = asNullableString(value.unit, `${path}.unit`);
  if (key === 'q') {
    validateRotation(value.value, `${path}.value`);
    const live = asRecord(value.live, `${path}.live`);
    if (
      unit !== null ||
      !asString(live.name, `${path}.live.name`) ||
      'min' in live ||
      'max' in live ||
      'angleMode' in live
    )
      fail('IR-E002', path, 'Invalid quaternion binding');
    validateOptionalSourceRef(value.source, `${path}.source`, sources);
    return;
  }
  asFiniteNumber(value.value, `${path}.value`);
  if (value.live !== undefined) {
    const live = asRecord(value.live, `${path}.live`);
    const min = asFiniteNumber(live.min, `${path}.live.min`);
    const max = asFiniteNumber(live.max, `${path}.live.max`);
    const mode = asNullableString(live.angleMode, `${path}.live.angleMode`);
    const valid =
      mode === null
        ? ['x', 'y', 'z'].includes(key) && unit === null
        : ['rx', 'ry', 'rz'].includes(key) &&
          (unit === null || unit === mode) &&
          validLiveAngle(mode, min, max);
    if (!asString(live.name, `${path}.live.name`) || min > max || !valid)
      fail('IR-E002', `${path}.live`, 'Invalid live transform binding');
  }
  validateOptionalSourceRef(value.source, `${path}.source`, sources);
}

function validateRepeat(
  value: Record<string, unknown>,
  path: string,
  sources: Map<number, number>,
): void {
  asNonNegativeInteger(value.iterations, `${path}.iterations`);
  const total = asInteger(value.total, `${path}.total`);
  if (total < 1) {
    fail('IR-E002', `${path}.total`, 'Repeat total must be at least 1');
  }
  asBoolean(value.includeZero, `${path}.includeZero`);
  asArray(value.transforms, `${path}.transforms`).forEach((transform, index) => {
    const transformPath = `${path}.transforms[${index}]`;
    const increment = asRecord(transform, transformPath);
    if (increment.live !== undefined) fail('IR-E002', transformPath, 'Live repeat increment');
    validateTransform(increment, transformPath, sources);
  });
  validateShape(value.body, `${path}.body`, sources);
  validateOptionalSourceRef(value.source, `${path}.source`, sources);
}

function validateCommandInvocation(
  value: Record<string, unknown>,
  path: string,
  sources: Map<number, number>,
): void {
  if (value.anchor !== undefined) {
    const label = asString(value.anchor, `${path}.anchor`);
    if (!label || label.length > 256) fail('IR-E002', path, 'Invalid anchor label');
  }
  if (value.sample !== undefined) {
    const sample = asRecord(value.sample, `${path}.sample`);
    if (!asString(value.name, `${path}.name`) || !Number.isFinite(sample.offset))
      fail('IR-E002', path, 'Expected a sampled rule name and finite frame offset');
    asBoolean(sample.reverse, `${path}.sample.reverse`);
    for (const field of [
      'material',
      'profile',
      'mesh',
      'glyphs',
      'bezier',
      'bevel',
      'rails',
      'uvrect',
    ]) {
      if (value[field] !== undefined)
        fail('IR-E002', path, 'A sampled rule cannot carry drawable metadata');
    }
    if (value.body !== null) validateShape(value.body, `${path}.body`, sources);
    validateOptionalSourceRef(value.source, `${path}.source`, sources);
    return;
  }
  if (value.name === 'MATERIAL') {
    if (value.body !== null || value.material === undefined)
      fail('MAT-E003', path, 'MATERIAL requires a patch and null body');
    validatePatch(value.material, `${path}.material`);
  } else if (value.material !== undefined)
    fail('MAT-E003', path, 'Material patch requires MATERIAL command');
  const commandName = asString(value.name, `${path}.name`);
  if (commandName.toUpperCase() === 'MESH') {
    const mesh = asString(value.mesh, `${path}.mesh`);
    if (!mesh || mesh.length > 256) fail('IR-E002', path, 'Invalid mesh name');
  } else if (value.mesh !== undefined) fail('IR-E002', path, 'Mesh metadata requires MESH');
  if (value.bezier !== undefined) {
    const args = asArray(value.bezier, path);
    if (args.length !== 7 || value.body !== null || value.profile !== undefined)
      fail('IR-E002', path, 'Invalid BEZIERTO arguments or body');
    for (let i = 0; i < 6; i++) asFiniteNumber(args[i], path);
    if (!validBezierSegments(asFiniteNumber(args[6], path)))
      fail('IR-E002', path, 'Invalid BEZIERTO segment count');
  }
  if (value.bevel !== undefined) {
    validateBevel(value.bevel, path);
    if (value.body !== null || value.profile !== undefined)
      fail('IR-E002', path, 'Invalid BEVEL body');
  }
  if (value.rails !== undefined) {
    const r = asRecord(value.rails, path);
    if (
      !asString(r.lower, path).length ||
      !asString(r.upper, path).length ||
      value.body === null ||
      value.profile !== undefined ||
      value.uvrect !== undefined
    )
      fail('IR-E002', path, 'Invalid rail command');
  }
  if (value.uvrect !== undefined) {
    const r = asArray(value.uvrect, path).map((v) => asFiniteNumber(v, path));
    if (
      r.length !== 4 ||
      !((r[2] ?? 0) > (r[0] ?? 0)) ||
      !((r[3] ?? 0) > (r[1] ?? 0)) ||
      value.body !== null ||
      value.profile !== undefined
    )
      fail('IR-E002', path, 'Invalid UV rectangle');
  }
  if (value.glyphs !== undefined) {
    const g = asRecord(value.glyphs, `${path}.glyphs`);
    if (!asString(g.font, path).length || value.body !== null || value.profile !== undefined)
      fail('IR-E002', path, 'Invalid glyph command');
    asString(g.text, path);
    if (asFiniteNumber(g.tolerance, path) <= 0) fail('IR-E002', path, 'Invalid glyph tolerance');
  }
  if (value.profile !== undefined) {
    const profile = asString(value.profile, `${path}.profile`);
    if (profile.length === 0) {
      fail('IR-E002', `${path}.profile`, 'Profile selector must be non-empty');
    }
  }
  if (value.body !== null) validateShape(value.body, `${path}.body`, sources);
  validateOptionalSourceRef(value.source, `${path}.source`, sources);
}

function validateLight(value: unknown, path: string): void {
  const light = asRecord(value, path);
  if (light.radius !== undefined && asFiniteNumber(light.radius, `${path}.radius`) < 0)
    fail('IR-E002', `${path}.radius`, 'Expected a nonnegative radius');
  asVec3(light.position, `${path}.position`);
  asVec3(light.color, `${path}.color`);
}

function validateCameraPose(value: unknown, path: string): void {
  const pose = asRecord(value, path);
  asVec3(pose.position, `${path}.position`);
  asVec4(pose.orientation, `${path}.orientation`);
  if (pose.target !== undefined) asVec3(pose.target, `${path}.target`);
}

function validateLineProfile(value: unknown, path: string): void {
  const profile = asRecord(value, path);
  if (profile.bevel !== undefined) validateBevel(profile.bevel, path);
  asArray(profile.points, `${path}.points`).forEach((point, index) => {
    const pointPath = `${path}.points[${index}]`;
    const record = asRecord(point, pointPath);
    asVec3(record.position, `${pointPath}.position`);
    asVec3(record.normal, `${pointPath}.normal`);
    asVec4(record.color, `${pointPath}.color`);
    asVec4(record.weight, `${pointPath}.weight`);
  });
  asBoolean(profile.closed, `${path}.closed`);
  asBoolean(profile.cap, `${path}.cap`);
  if (profile.contours !== undefined) {
    if (asArray(profile.points, path).length !== 0 || profile.closed !== false)
      fail('IR-E002', path, 'Compound profiles require empty points and closed=false');
    asArray(profile.contours, `${path}.contours`).forEach((entry, i) => {
      const contour = asRecord(entry, `${path}.contours[${i}]`);
      if ('contours' in contour || 'polygonStarts' in contour)
        fail('IR-E002', path, 'Nested contours are invalid');
      validateLineProfile({ ...contour, cap: false }, `${path}.contours[${i}]`);
    });
  }
  if (
    profile.polygonStarts !== undefined &&
    (profile.bevel !== undefined ||
      !validPolygonStarts(
        profile.polygonStarts,
        profile.contours as readonly LineProfileContour[] | undefined,
        profile.cap === true,
      ))
  )
    fail('IR-E002', path, 'Invalid polygon groups');
}

function validateCommand(value: unknown, path: string, profileNames: Set<string>): void {
  const command = asRecord(value, path);
  if ('source' in command) {
    fail('IR-E002', `${path}.source`, 'CommandStream commands must not carry source spans in v1');
  }
  const kind = requireKind(
    command,
    ['vertex', 'segment', 'isosurface', 'ball', 'mesh', 'solid'],
    path,
  );
  if (kind === 'vertex' || kind === 'ball') {
    validateFrame(command.frame, `${path}.frame`);
    return;
  }
  if (kind === 'segment') {
    validateFrame(command.from, `${path}.from`);
    validateFrame(command.to, `${path}.to`);
    if (command.command !== undefined) {
      asString(command.command, `${path}.command`);
    }
    if (command.path !== undefined) {
      asNonNegativeInteger(command.path, `${path}.path`);
    }
    if (command.profile !== undefined) {
      const profile = asString(command.profile, `${path}.profile`);
      if (
        profile.length === 0 ||
        typeof command.command !== 'string' ||
        !isProfileCommand(command.command) ||
        !profileNames.has(profile)
      ) {
        fail(
          'IR-E002',
          `${path}.profile`,
          'Segment profiles require a LINETO/ALINETO command and a lineProfiles entry',
        );
      }
    }
    return;
  }
  const name = asString(command.name, `${path}.name`);
  if (kind === 'mesh' && (!name || name.length > 256)) fail('IR-E002', path, 'Invalid mesh name');
  validateFrame(command.frame, `${path}.frame`);
}

function validateFrame(value: unknown, path: string): void {
  const frame = asRecord(value, path);
  if (frame.material !== undefined) validatePatch(frame.material, `${path}.material`);
  asVec3(frame.position, `${path}.position`);
  asVec4(frame.orientation, `${path}.orientation`);
  asFiniteNumber(frame.scale, `${path}.scale`);
  asVec4(frame.color, `${path}.color`);
  asVec4(frame.weight, `${path}.weight`);
  if (frame.bone !== undefined) {
    asNonNegativeInteger(frame.bone, `${path}.bone`);
  }
}

function validateSourceTable(value: unknown, path: string): Map<number, number> {
  const table = new Map<number, number>();
  asArray(value, path).forEach((entry, index) => {
    const record = asRecord(entry, `${path}[${index}]`);
    const id = asNonNegativeInteger(record.id, `${path}[${index}].id`);
    if (table.has(id)) {
      fail('IR-E002', `${path}[${index}].id`, `Duplicate source id ${id}`);
    }
    const length = asNonNegativeInteger(record.length, `${path}[${index}].length`);
    asNullableString(record.uri, `${path}[${index}].uri`);
    asNullableString(record.hash, `${path}[${index}].hash`);
    table.set(id, length);
  });
  return table;
}

function validateOptionalSourceRef(
  value: unknown,
  path: string,
  sources: Map<number, number>,
): void {
  if (value === undefined) return;
  if (value === null) {
    fail('IR-E005', path, 'Invalid source reference');
  }
  validateSourceRef(value, path, sources);
}

function validateSourceRef(value: unknown, path: string, sources: Map<number, number>): void {
  const ref = asRecord(value, path);
  const sourceId = sourceInteger(ref.sourceId, `${path}.sourceId`);
  const length = sources.get(sourceId);
  if (length === undefined) {
    fail('IR-E005', `${path}.sourceId`, `Unknown sourceId ${sourceId}`);
  }
  const start = sourceInteger(ref.start, `${path}.start`);
  const end = sourceInteger(ref.end, `${path}.end`);
  const line = sourceInteger(ref.line, `${path}.line`);
  const column = sourceInteger(ref.column, `${path}.column`);
  if (start < 0 || end < start || end > length || line < 1 || column < 1) {
    fail('IR-E005', path, 'Invalid source reference');
  }
}

function sourceInteger(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    fail('IR-E005', path, 'Invalid source reference');
  }
  return value;
}

function asRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail('IR-E002', path, 'Expected an object');
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    fail('IR-E002', path, 'Expected a plain object');
  }
  return value as Record<string, unknown>;
}

function asArray(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value)) {
    fail('IR-E002', path, 'Expected an array');
  }
  return value as readonly unknown[];
}

function asString(value: unknown, path: string): string {
  if (typeof value !== 'string') {
    fail('IR-E002', path, 'Expected a string');
  }
  return value;
}

function asNullableString(value: unknown, path: string): string | null {
  if (value === null) return null;
  return asString(value, path);
}

function asBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') {
    fail('IR-E002', path, 'Expected a boolean');
  }
  return value;
}

function asFiniteNumber(value: unknown, path: string): number {
  if (typeof value !== 'number') {
    fail('IR-E002', path, 'Expected a number');
  }
  if (!Number.isFinite(value)) {
    fail('IR-E003', path, 'Expected a finite number');
  }
  return value;
}

function asNullableFiniteNumber(value: unknown, path: string): number | null {
  if (value === null) return null;
  return asFiniteNumber(value, path);
}

function asInteger(value: unknown, path: string): number {
  const number = asFiniteNumber(value, path);
  if (!Number.isInteger(number)) {
    fail('IR-E002', path, 'Expected an integer');
  }
  return number;
}

function asNullableInteger(value: unknown, path: string): number | null {
  if (value === null) return null;
  return asInteger(value, path);
}

function asNullableNonNegativeInteger(value: unknown, path: string): number | null {
  if (value === null) return null;
  return asNonNegativeInteger(value, path);
}

function asNonNegativeInteger(value: unknown, path: string): number {
  const number = asInteger(value, path);
  if (number < 0) {
    fail('IR-E002', path, 'Expected a non-negative integer');
  }
  return number;
}

function asVec3(value: unknown, path: string): Vec3 {
  const array = asArray(value, path);
  if (array.length !== 3) {
    fail('IR-E002', path, 'Expected 3 numbers');
  }
  return [
    asFiniteNumber(array[0], `${path}[0]`),
    asFiniteNumber(array[1], `${path}[1]`),
    asFiniteNumber(array[2], `${path}[2]`),
  ] as const;
}

function asVec4(value: unknown, path: string): Vec4 {
  const array = asArray(value, path);
  if (array.length !== 4) {
    fail('IR-E002', path, 'Expected 4 numbers');
  }
  return [
    asFiniteNumber(array[0], `${path}[0]`),
    asFiniteNumber(array[1], `${path}[1]`),
    asFiniteNumber(array[2], `${path}[2]`),
    asFiniteNumber(array[3], `${path}[3]`),
  ] as const;
}

function requireKind(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
): string {
  const kind = record.kind;
  if (typeof kind !== 'string') {
    fail('IR-E002', `${path}.kind`, 'Missing kind');
  }
  if (!allowed.includes(kind)) {
    fail('IR-E004', `${path}.kind`, `Unknown kind "${kind}"`);
  }
  return kind;
}

function validateEnum(value: unknown, allowed: readonly string[], path: string): void {
  const text = asString(value, path);
  if (!allowed.includes(text)) {
    fail('IR-E002', path, `Expected one of ${allowed.join(', ')}`);
  }
}

function validateEnumOrNull(value: unknown, allowed: readonly string[], path: string): void {
  if (value === null) return;
  validateEnum(value, allowed, path);
}

function isProfileCommand(name: string): boolean {
  const upper = name.toUpperCase();
  return upper === 'LINETO' || upper === 'ALINETO';
}

function validatePatch(value: unknown, path: string): void {
  try {
    validateMaterialPatch(value);
  } catch (error) {
    fail('MAT-E002', path, error instanceof Error ? error.message : 'Invalid material patch');
  }
}

function validateBevel(value: unknown, path: string): void {
  const b = asRecord(value, path);
  if (b.permissive !== undefined) asBoolean(b.permissive, `${path}.permissive`);
  if (b.edgecollapse !== undefined) asBoolean(b.edgecollapse, `${path}.edgecollapse`);
  if (b.miterlimit !== undefined && asFiniteNumber(b.miterlimit, path) < 1)
    fail('IR-E002', path, 'Invalid miterlimit');
  const width = asFiniteNumber(b.width, path);
  const depth = asFiniteNumber(b.depth, path);
  const segments = asFiniteNumber(b.segments, path);
  if (width <= 0 || depth <= 0 || !Number.isInteger(segments) || segments < 1 || segments > 32)
    fail('IR-E002', path, 'Invalid bevel dimensions');
}
