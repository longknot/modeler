import type { ParamValue, SourceRef } from '../ir/index.js';
import { readQuaternion } from '../math/quaternions.js';
import type { Param, ParamLiteral, Preset } from './ast.js';
import type { Span } from './token.js';

export type { ParamValue } from '../ir/types.js';

export interface ParamDef {
  readonly live?: true;
  readonly name: string;
  readonly type: 'int' | 'float' | 'bool' | 'enum' | 'quaternion';
  readonly defaultValue: ParamValue;
  readonly min: number | null;
  readonly max: number | null;
  readonly items: readonly string[] | null;
  readonly source?: SourceRef;
}

export interface PresetDef {
  readonly name: string;
  readonly values: Readonly<Record<string, ParamValue>>;
  readonly source?: SourceRef;
}

export interface ModuleResolver {
  resolve(spec: string): string | undefined;
  /** Scene defaults for parameters declared directly in this module. */
  resolveParams?(spec: string): Readonly<Record<string, ParamValue>> | undefined;
}

export interface ParamDiagnostic {
  readonly code: string;
  readonly message: string;
  readonly span?: Span;
  /** Zero-based preset index for preset diagnostics. */
  readonly index?: number;
}

type Checked<T> =
  | { readonly ok: true; readonly value: T; readonly diagnostic: null }
  | { readonly ok: false; readonly value: null; readonly diagnostic: ParamDiagnostic };

const PARAM_TYPES = new Set(['int', 'float', 'bool', 'enum', 'quaternion']);

function ok<T>(value: T): Checked<T> {
  return { ok: true, value, diagnostic: null };
}

function fail<T>(code: string, message: string, span?: Span, index?: number): Checked<T> {
  const diagnostic: ParamDiagnostic = { code, message };
  if (span !== undefined) (diagnostic as { span?: Span }).span = span;
  if (index !== undefined) (diagnostic as { index?: number }).index = index;
  return { ok: false, value: null, diagnostic };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function literalValue(literal: ParamLiteral): ParamValue {
  if (literal.kind === 'boolean') return literal.value;
  return literal.value;
}

function checkTypedValue(
  type: ParamDef['type'],
  value: unknown,
  min: number | null,
  max: number | null,
  items: readonly string[] | null,
  span: Span | undefined,
  unknownCode: string,
): Checked<ParamValue> {
  if (type === 'quaternion') {
    const rotation = readQuaternion(value);
    return rotation
      ? ok(rotation)
      : fail(unknownCode, 'Expected a nondegenerate XYZW quaternion', span);
  }
  if (type === 'int') {
    if (!isFiniteNumber(value) || !Number.isInteger(value)) {
      return fail(unknownCode, 'Expected an integer parameter value', span);
    }
    if (min !== null && value < min) {
      return fail(unknownCode, `Parameter value ${value} is below the minimum ${min}`, span);
    }
    if (max !== null && value > max) {
      return fail(unknownCode, `Parameter value ${value} is above the maximum ${max}`, span);
    }
    return ok(value);
  }
  if (type === 'float') {
    if (!isFiniteNumber(value)) {
      return fail(unknownCode, 'Expected a finite numeric parameter value', span);
    }
    if (min !== null && value < min) {
      return fail(unknownCode, `Parameter value ${value} is below the minimum ${min}`, span);
    }
    if (max !== null && value > max) {
      return fail(unknownCode, `Parameter value ${value} is above the maximum ${max}`, span);
    }
    return ok(value);
  }
  if (type === 'bool') {
    if (typeof value !== 'boolean') {
      return fail(unknownCode, 'Expected a boolean parameter value', span);
    }
    return ok(value);
  }
  if (typeof value !== 'string') {
    return fail(unknownCode, 'Expected an enum item name', span);
  }
  if (items === null || !items.includes(value)) {
    return fail(unknownCode, `Unknown enum item "${value}"`, span);
  }
  return ok(value);
}

export function validateParamDeclaration(decl: Param): Checked<ParamDef> {
  if (!PARAM_TYPES.has(decl.paramType)) {
    return fail('PARAM-E001', `Unknown parameter type "${decl.paramType}"`, decl.span);
  }
  const type = decl.paramType as ParamDef['type'];
  if (type === 'quaternion') {
    if (
      !decl.live ||
      decl.defaultValue !== null ||
      decl.min !== null ||
      decl.max !== null ||
      decl.items !== null
    )
      return fail('PARAM-E001', 'Expected param live quaternion NAME', decl.span);
    return ok({
      name: decl.name,
      type,
      live: true,
      defaultValue: [0, 0, 0, 1],
      min: null,
      max: null,
      items: null,
    });
  }
  if (!decl.defaultValue) return fail('PARAM-E001', 'Missing parameter default', decl.span);
  if (decl.live && ((type !== 'int' && type !== 'float') || decl.min === null || decl.max === null))
    return fail(
      'PARAM-E001',
      'Live parameters require an int or float with a finite range',
      decl.span,
    );
  const literal = decl.defaultValue;
  const defaultValue = literalValue(literal);

  if (decl.min !== null || decl.max !== null) {
    if (type !== 'int' && type !== 'float') {
      return fail('PARAM-E001', 'Only numeric parameters may declare a range', decl.span);
    }
    if (
      decl.min === null ||
      decl.max === null ||
      !Number.isFinite(decl.min) ||
      !Number.isFinite(decl.max) ||
      decl.min > decl.max
    ) {
      return fail('PARAM-E001', 'Invalid parameter range', decl.span);
    }
    if (type === 'int' && (!Number.isInteger(decl.min) || !Number.isInteger(decl.max))) {
      return fail('PARAM-E001', 'Integer parameter bounds must be integers', decl.span);
    }
  }

  if (decl.items !== null) {
    if (type !== 'enum') {
      return fail('PARAM-E001', 'Only enum parameters may declare items', decl.span);
    }
    if (decl.items.length === 0) {
      return fail('PARAM-E001', 'Enum parameters require at least one item', decl.span);
    }
    if (new Set(decl.items).size !== decl.items.length) {
      return fail('PARAM-E001', 'Enum items must be unique', decl.span);
    }
  } else if (type === 'enum') {
    return fail('PARAM-E001', 'Enum parameters require an item list', decl.span);
  }

  const checked = checkTypedValue(
    type,
    defaultValue,
    decl.min,
    decl.max,
    decl.items,
    decl.span,
    'PARAM-E001',
  );
  if (!checked.ok) return checked;

  return ok({
    name: decl.name,
    ...(decl.live && { live: true }),
    type,
    defaultValue: checked.value,
    min: decl.min,
    max: decl.max,
    items: type === 'enum' ? decl.items : null,
  });
}

export interface ParamBinding {
  readonly defs: readonly ParamDef[];
  readonly values: Readonly<Record<string, ParamValue>>;
}

export function bindParams(
  defs: readonly ParamDef[],
  supplied: Readonly<Record<string, ParamValue>> | undefined,
): Checked<ParamBinding> {
  const byName = new Map(defs.map((def) => [def.name, def]));
  const values = Object.create(null) as Record<string, ParamValue>;
  if (supplied !== undefined) {
    for (const name of Object.keys(supplied)) {
      if (!byName.has(name)) {
        return fail('PARAM-E003', `Unknown parameter "${name}"`);
      }
    }
  }
  for (const def of defs) {
    const hasValue = supplied !== undefined && Object.hasOwn(supplied, def.name);
    if (!hasValue) {
      values[def.name] = def.defaultValue;
      continue;
    }
    const checked = checkTypedValue(
      def.type,
      supplied[def.name],
      def.min,
      def.max,
      def.items,
      undefined,
      'PARAM-E002',
    );
    if (!checked.ok) return checked;
    values[def.name] = checked.value;
  }
  return ok({ defs, values });
}

export function validatePresets(
  presets: readonly Preset[],
  defs: readonly ParamDef[],
): Checked<readonly PresetDef[]> {
  const byName = new Map(defs.map((def) => [def.name, def]));
  const seen = new Set<string>();
  const result: PresetDef[] = [];
  for (const [index, preset] of presets.entries()) {
    if (seen.has(preset.name)) {
      return fail('PARAM-E004', `Duplicate preset "${preset.name}"`, preset.span, index);
    }
    seen.add(preset.name);

    const values = Object.create(null) as Record<string, ParamValue>;
    const assigned = new Set<string>();
    for (const assignment of preset.assignments) {
      if (assigned.has(assignment.name)) {
        return fail(
          'PARAM-E004',
          `Duplicate assignment to "${assignment.name}" in preset "${preset.name}"`,
          assignment.span,
          index,
        );
      }
      assigned.add(assignment.name);
      const def = byName.get(assignment.name);
      if (def === undefined) {
        return fail(
          'PARAM-E004',
          `Unknown parameter "${assignment.name}" in preset "${preset.name}"`,
          assignment.span,
          index,
        );
      }
      const checked = checkTypedValue(
        def.type,
        literalValue(assignment.value),
        def.min,
        def.max,
        def.items,
        assignment.span,
        'PARAM-E004',
      );
      if (!checked.ok) {
        const diagnostic = checked.diagnostic;
        return fail(diagnostic.code, diagnostic.message, diagnostic.span, index);
      }
      values[assignment.name] = checked.value;
    }
    result.push({ name: preset.name, values });
  }
  return ok(result);
}

export function resolveNumericParam(
  name: string,
  values: Readonly<Record<string, ParamValue>>,
  span: Span,
): Checked<number> {
  if (!Object.hasOwn(values, name)) {
    return fail('PARAM-E003', `Unknown parameter "${name}"`, span);
  }
  const value = values[name];
  if (typeof value !== 'number') {
    return fail('PARAM-E002', `Parameter "${name}" is not numeric`, span);
  }
  return ok(value);
}
