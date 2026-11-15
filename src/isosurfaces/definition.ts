import type { IrExpression, IsosurfaceDef, SourceRef } from '../ir/index.js';
import {
  evaluateExpression,
  validateExpressionIdentifiers,
  validateExpressionStructure,
} from './expression.js';
import type {
  ExpressionFieldOptions,
  FieldBounds,
  IsoDiagnostic,
  IsoResult,
  ScalarField,
  Vec3,
} from './types.js';

const DEFAULT_MIN: Vec3 = [-1, -1, -1];
const DEFAULT_MAX: Vec3 = [1, 1, 1];
const DEFAULT_RESOLUTION: readonly [number, number, number] = [10, 10, 10];
const DIFFERENCE_STEP = 1e-5;

export interface SourceCarrier {
  readonly source?: SourceRef;
}

export function expressionField(
  expression: IrExpression,
  options?: ExpressionFieldOptions,
): IsoResult<ScalarField> {
  try {
    const expressionDiagnostic =
      validateExpressionStructure(expression) ?? validateExpressionIdentifiers(expression);
    if (expressionDiagnostic !== null) {
      return failure(expressionDiagnostic);
    }
    const bounds = readBounds(options?.bounds, DEFAULT_MIN, DEFAULT_MAX);
    if (bounds === null) return failure(invalidBounds());
    const resolution = readResolution(options?.resolution, DEFAULT_RESOLUTION);
    if (resolution === null) return failure(invalidResolution());
    return success(makeExpressionField(expression, bounds, resolution));
  } catch {
    return failure(diagnostic('ISO-E001', 'Malformed expression AST'));
  }
}

export function definitionField(definition: IsosurfaceDef): IsoResult<ScalarField> {
  try {
    return definitionFieldUnsafe(definition);
  } catch {
    return failure(diagnostic('ISO-E001', 'Malformed isosurface definition'));
  }
}

function definitionFieldUnsafe(definition: IsosurfaceDef): IsoResult<ScalarField> {
  if (typeof definition !== 'object' || definition === null) {
    return failure(diagnostic('ISO-E001', 'Malformed isosurface definition'));
  }
  const source = definition.source;
  const record = definition as unknown as Record<string, unknown>;
  if (record.kind !== 'isosurface' || typeof record.name !== 'string') {
    return failure(diagnostic('ISO-E001', 'Malformed isosurface definition', source));
  }
  const properties = record.properties;
  if (!Array.isArray(properties)) {
    return failure(diagnostic('ISO-E001', 'Malformed isosurface definition', source));
  }

  const shapeError = validatePropertyShapes(properties, source);
  if (shapeError !== null) return failure(shapeError);

  const axisRanges: Array<{ axis: string; min: number; max: number; resolution: number }> = [];
  const expressions: IrExpression[] = [];
  for (const property of properties) {
    const entry = property as Record<string, unknown>;
    if (entry.kind === 'axis-range') {
      axisRanges.push({
        axis: entry.axis as string,
        min: entry.min as number,
        max: entry.max as number,
        resolution: entry.resolution as number,
      });
    } else {
      expressions.push(entry.expression as IrExpression);
    }
  }
  if (expressions.length === 0) {
    return failure(diagnostic('ISO-E001', 'Isosurface definition has no function', source));
  }

  for (const range of axisRanges) {
    if (!(range.min < range.max) || !Number.isFinite(range.min) || !Number.isFinite(range.max)) {
      return failure(invalidBounds(source));
    }
    if (!Number.isInteger(range.resolution) || range.resolution < 1) {
      return failure(invalidResolution(source));
    }
  }

  for (const expression of expressions) {
    const expressionDiagnostic = validateExpressionStructure(expression);
    if (expressionDiagnostic !== null) {
      return failure({ ...expressionDiagnostic, ...(source === undefined ? {} : { source }) });
    }
  }
  for (const expression of expressions) {
    const expressionDiagnostic = validateExpressionIdentifiers(expression);
    if (expressionDiagnostic !== null) {
      return failure({ ...expressionDiagnostic, ...(source === undefined ? {} : { source }) });
    }
  }

  const min: [number, number, number] = [...DEFAULT_MIN];
  const max: [number, number, number] = [...DEFAULT_MAX];
  const resolution: [number, number, number] = [...DEFAULT_RESOLUTION];
  for (const range of axisRanges) {
    const axes: number[] =
      range.axis === 'xyz' ? [0, 1, 2] : range.axis === 'x' ? [0] : range.axis === 'y' ? [1] : [2];
    for (const axis of axes) {
      min[axis] = range.min;
      max[axis] = range.max;
      resolution[axis] = range.resolution;
    }
  }

  const bounds = readBounds({ min, max } as FieldBounds, DEFAULT_MIN, DEFAULT_MAX);
  if (bounds === null) return failure(invalidBounds(source));
  const validatedResolution = readResolution(
    resolution as readonly [number, number, number],
    DEFAULT_RESOLUTION,
  );
  if (validatedResolution === null) return failure(invalidResolution(source));

  const last = expressions[expressions.length - 1] as IrExpression;
  return success(makeExpressionField(last, bounds, validatedResolution));
}

function validatePropertyShapes(
  properties: readonly unknown[],
  source: SourceRef | undefined,
): IsoDiagnostic | null {
  for (const property of properties) {
    if (typeof property !== 'object' || property === null || Array.isArray(property)) {
      return diagnostic('ISO-E001', 'Malformed isosurface property', source);
    }
    const entry = property as Record<string, unknown>;
    if (entry.kind === 'axis-range') {
      if (
        (entry.axis !== 'x' && entry.axis !== 'y' && entry.axis !== 'z' && entry.axis !== 'xyz') ||
        typeof entry.min !== 'number' ||
        typeof entry.max !== 'number' ||
        typeof entry.resolution !== 'number'
      ) {
        return diagnostic('ISO-E001', 'Malformed isosurface axis range', source);
      }
    } else if (entry.kind === 'function') {
      if (typeof entry.expression !== 'object' || entry.expression === null) {
        return diagnostic('ISO-E001', 'Malformed isosurface function', source);
      }
    } else {
      return diagnostic('ISO-E001', 'Malformed isosurface property kind', source);
    }
  }
  return null;
}

function makeExpressionField(
  expression: IrExpression,
  bounds: FieldBounds,
  resolution: readonly [number, number, number],
): ScalarField {
  const valueAt = (x: number, y: number, z: number): number =>
    evaluateExpression(expression, x, y, z);
  return {
    bounds,
    resolution,
    valueAt,
    gradientAt: (x, y, z) => [
      (valueAt(x + DIFFERENCE_STEP, y, z) - valueAt(x - DIFFERENCE_STEP, y, z)) /
        (2 * DIFFERENCE_STEP),
      (valueAt(x, y + DIFFERENCE_STEP, z) - valueAt(x, y - DIFFERENCE_STEP, z)) /
        (2 * DIFFERENCE_STEP),
      (valueAt(x, y, z + DIFFERENCE_STEP) - valueAt(x, y, z - DIFFERENCE_STEP)) /
        (2 * DIFFERENCE_STEP),
    ],
  };
}

function readBounds(
  bounds: FieldBounds | undefined,
  defaultMin: Vec3,
  defaultMax: Vec3,
): FieldBounds | null {
  if (bounds === undefined) return { min: [...defaultMin], max: [...defaultMax] };
  if (typeof bounds !== 'object' || bounds === null) return null;
  const min = bounds.min;
  const max = bounds.max;
  const minValues = readVec3(min);
  const maxValues = readVec3(max);
  if (minValues === null || maxValues === null) return null;
  for (let axis = 0; axis < 3; axis++) {
    if (!((minValues[axis] as number) < (maxValues[axis] as number))) return null;
  }
  return { min: minValues, max: maxValues };
}

function readVec3(value: unknown): Vec3 | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const entries: number[] = [];
  for (const entry of value) {
    if (typeof entry !== 'number' || !Number.isFinite(entry)) return null;
    entries.push(entry);
  }
  return entries as unknown as Vec3;
}

function readResolution(
  resolution: readonly [number, number, number] | undefined,
  fallback: readonly [number, number, number],
): readonly [number, number, number] | null {
  if (resolution === undefined) return [...fallback];
  if (!Array.isArray(resolution) || resolution.length !== 3) return null;
  const entries: number[] = [];
  for (const entry of resolution) {
    if (typeof entry !== 'number' || !Number.isInteger(entry) || entry < 1) return null;
    entries.push(entry);
  }
  return entries as unknown as readonly [number, number, number];
}

function invalidBounds(source?: SourceRef): IsoDiagnostic {
  return diagnostic('ISO-E003', 'Invalid isosurface bounds', source);
}

function invalidResolution(source?: SourceRef): IsoDiagnostic {
  return diagnostic('ISO-E003', 'Invalid isosurface resolution', source);
}

function diagnostic(code: string, message: string, source?: SourceRef): IsoDiagnostic {
  return source === undefined ? { code, message } : { code, message, source };
}

function failure<T>(value: IsoDiagnostic): IsoResult<T> {
  return { ok: false, value: null, diagnostics: [value] };
}

function success<T>(value: T): IsoResult<T> {
  return { ok: true, value, diagnostics: [] };
}
