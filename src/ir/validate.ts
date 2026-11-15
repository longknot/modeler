import { type CommandStream, type Document, IR_VERSION, type Vec3, type Vec4 } from './types.js';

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
    asArray(document.commands, 'commands').forEach((command, index) => {
      validateCommand(command, `commands[${index}]`);
    });
    return { ok: true, value: value as CommandStream, diagnostics: [] };
  } catch (error) {
    return toResult(error);
  }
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

  if (scene.paramValues !== undefined) {
    validateParamValues(scene.paramValues, `${path}.paramValues`);
  }
}

function validateParamValues(value: unknown, path: string): void {
  const record = asRecord(value, path);
  for (const [key, entry] of Object.entries(record)) {
    if (typeof entry === 'number') {
      asFiniteNumber(entry, `${path}.${key}`);
      continue;
    }
    if (typeof entry !== 'boolean' && typeof entry !== 'string') {
      fail('IR-E002', `${path}.${key}`, 'Parameter values must be numbers, booleans, or strings');
    }
  }
}

function validateRule(value: unknown, path: string, sources: Map<number, number>): void {
  const rule = asRecord(value, path);
  requireKind(rule, ['rule'], path);
  asString(rule.name, `${path}.name`);
  asFiniteNumber(rule.weight, `${path}.weight`);
  validateShape(rule.body, `${path}.body`, sources);
  validateOptionalSourceRef(rule.source, `${path}.source`, sources);
}

function validateSelector(value: unknown, path: string, sources: Map<number, number>): void {
  const selector = asRecord(value, path);
  requireKind(selector, ['selector'], path);
  asString(selector.name, `${path}.name`);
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
  validateBackground(settings.background, `${path}.background`);
  asNullableInteger(settings.hashsize, `${path}.hashsize`);
  asNullableFiniteNumber(settings.cellsize, `${path}.cellsize`);
  asBoolean(settings.center, `${path}.center`);
  validateNormal(settings.normal, `${path}.normal`);
  asNullableString(settings.linerule, `${path}.linerule`);
  asNullableString(settings.camerarule, `${path}.camerarule`);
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
  requireKind(isosurface, ['isosurface'], path);
  asString(isosurface.name, `${path}.name`);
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

function validateShape(value: unknown, path: string, sources: Map<number, number>): void {
  const shape = asRecord(value, path);
  requireKind(shape, ['shape'], path);
  asArray(shape.items, `${path}.items`).forEach((item, index) => {
    const itemPath = `${path}.items[${index}]`;
    const record = asRecord(item, itemPath);
    const kind = requireKind(record, ['transform', 'command'], itemPath);
    if (kind === 'transform') {
      validateTransform(record, itemPath, sources);
    } else {
      validateCommandInvocation(record, itemPath, sources);
    }
  });
  validateOptionalSourceRef(shape.source, `${path}.source`, sources);
}

function validateTransform(
  value: Record<string, unknown>,
  path: string,
  sources: Map<number, number>,
): void {
  asString(value.key, `${path}.key`);
  asFiniteNumber(value.value, `${path}.value`);
  asNullableString(value.unit, `${path}.unit`);
  validateOptionalSourceRef(value.source, `${path}.source`, sources);
}

function validateCommandInvocation(
  value: Record<string, unknown>,
  path: string,
  sources: Map<number, number>,
): void {
  asString(value.name, `${path}.name`);
  if (value.body !== null) validateShape(value.body, `${path}.body`, sources);
  validateOptionalSourceRef(value.source, `${path}.source`, sources);
}

function validateCommand(value: unknown, path: string): void {
  const command = asRecord(value, path);
  if ('source' in command) {
    fail('IR-E002', `${path}.source`, 'CommandStream commands must not carry source spans in v1');
  }
  const kind = requireKind(command, ['vertex', 'segment', 'isosurface'], path);
  if (kind === 'vertex') {
    validateFrame(command.frame, `${path}.frame`);
    return;
  }
  if (kind === 'segment') {
    validateFrame(command.from, `${path}.from`);
    validateFrame(command.to, `${path}.to`);
    if (command.command !== undefined) {
      asString(command.command, `${path}.command`);
    }
    return;
  }
  asString(command.name, `${path}.name`);
  validateFrame(command.frame, `${path}.frame`);
}

function validateFrame(value: unknown, path: string): void {
  const frame = asRecord(value, path);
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
