import { describe, expect, it } from 'vitest';

import { definitionField, expressionField } from '../../../src/isosurfaces/index.js';
import {
  axisRange,
  binary,
  call,
  definition,
  functionProperty,
  number,
  variable,
} from './helpers.js';

describe('isosurface definitions and expression fields', () => {
  it('[ISO-R002] applies axis ranges in order with defaults', () => {
    const result = definitionField(
      definition('BLOB', [
        axisRange('xyz', -2, 2, 4),
        axisRange('x', -1, 1, 8),
        axisRange('y', -3, 3, 6),
        functionProperty(variable('x')),
      ]),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.bounds).toEqual({ min: [-1, -3, -2], max: [1, 3, 2] });
      expect(result.value.resolution).toEqual([8, 6, 4]);
    }

    const defaults = definitionField(definition('DEFAULTS', [functionProperty(variable('x'))]));
    expect(defaults.ok).toBe(true);
    if (defaults.ok) {
      expect(defaults.value.bounds).toEqual({ min: [-1, -1, -1], max: [1, 1, 1] });
      expect(defaults.value.resolution).toEqual([10, 10, 10]);
    }
  });

  it('[ISO-R002] reports unknown identifiers as ISO-E002', () => {
    const identifier = definitionField(
      definition('BLOB', [functionProperty(variable('w' as never))]),
    );
    expect(identifier.ok).toBe(false);
    if (!identifier.ok) expect(identifier.diagnostics[0]?.code).toBe('ISO-E002');

    const unknownFunction = definitionField(
      definition('BLOB', [functionProperty(call('foo', variable('x')))]),
    );
    expect(unknownFunction.ok).toBe(false);
    if (!unknownFunction.ok) expect(unknownFunction.diagnostics[0]?.code).toBe('ISO-E002');
  });

  it('[ISO-R002] reports malformed definitions as ISO-E001', () => {
    const missingFunction = definitionField(definition('BLOB', [axisRange('xyz', -1, 1, 4)]));
    expect(missingFunction.ok).toBe(false);
    if (!missingFunction.ok) expect(missingFunction.diagnostics[0]?.code).toBe('ISO-E001');

    const wrongArity = definitionField(
      definition('BLOB', [functionProperty(call('sin', variable('x'), variable('y')))]),
    );
    expect(wrongArity.ok).toBe(false);
    if (!wrongArity.ok) expect(wrongArity.diagnostics[0]?.code).toBe('ISO-E001');

    const malformed = definition('BLOB', [
      { kind: 'function', expression: { kind: 'wat' } as never },
    ]);
    const malformedResult = definitionField(malformed);
    expect(malformedResult.ok).toBe(false);
    if (!malformedResult.ok) expect(malformedResult.diagnostics[0]?.code).toBe('ISO-E001');

    const malformedShapes = [
      null,
      { kind: 'sphere', name: 'BLOB', properties: [] },
      { kind: 'isosurface', name: 7, properties: [] },
      { kind: 'isosurface', name: 'BLOB', properties: 'nope' },
      { kind: 'isosurface', name: 'BLOB', properties: [{ kind: 'wat' }] },
      { kind: 'isosurface', name: 'BLOB', properties: [null] },
    ];
    for (const shape of malformedShapes) {
      const result = definitionField(shape as never);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.diagnostics[0]?.code).toBe('ISO-E001');
    }
  });

  it('[ISO-R002] reports invalid bounds and resolutions as ISO-E003', () => {
    for (const properties of [
      [axisRange('x', 1, 1, 4), functionProperty(variable('x'))],
      [axisRange('x', 2, -2, 4), functionProperty(variable('x'))],
      [axisRange('xyz', -1, 1, 0), functionProperty(variable('x'))],
      [axisRange('xyz', -1, 1, 2.5), functionProperty(variable('x'))],
    ] as const) {
      const result = definitionField(definition('BLOB', properties));
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.diagnostics[0]?.code).toBe('ISO-E003');
    }
  });

  it('[ISO-R002] validates direct expression field options', () => {
    const invalidOptions = [
      { bounds: { min: [0, -1, -1] as const, max: [0, 1, 1] as const } },
      { bounds: { min: [-1, -1, Number.POSITIVE_INFINITY] as const, max: [1, 1, 1] as const } },
      { resolution: [0, 1, 1] as const },
      { resolution: [1, 1.5, 1] as const },
    ];
    for (const options of invalidOptions) {
      const result = expressionField(variable('x'), options as never);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.diagnostics[0]?.code).toBe('ISO-E003');
    }
  });

  it('[ISO-R002] uses first-error validation order', () => {
    const definitionWithBadRangeAndUnknownFunction = definitionField(
      definition('BLOB', [axisRange('xyz', 1, 1, 0), functionProperty(call('foo', variable('x')))]),
    );
    expect(definitionWithBadRangeAndUnknownFunction.ok).toBe(false);
    if (!definitionWithBadRangeAndUnknownFunction.ok) {
      expect(definitionWithBadRangeAndUnknownFunction.diagnostics[0]?.code).toBe('ISO-E003');
    }

    const expressionWithUnknownFunction = expressionField(call('foo', variable('x')));
    expect(expressionWithUnknownFunction.ok).toBe(false);
    if (!expressionWithUnknownFunction.ok) {
      expect(expressionWithUnknownFunction.diagnostics[0]?.code).toBe('ISO-E002');
    }
  });

  it('[ISO-R002] validates superseded function properties', () => {
    const result = definitionField(
      definition('BLOB', [
        functionProperty(call('unknown', variable('x'))),
        functionProperty(binary('+', variable('x'), number(1))),
      ]),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('ISO-E002');
  });

  it('[ISO-R002] applies expression field defaults', () => {
    const result = expressionField(variable('x'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.bounds).toEqual({ min: [-1, -1, -1], max: [1, 1, 1] });
    expect(result.value.resolution).toEqual([10, 10, 10]);
  });

  it('[ISO-R002] uses the last function property', () => {
    const result = definitionField(
      definition('BLOB', [
        functionProperty(binary('+', variable('x'), number(100))),
        functionProperty(binary('+', variable('y'), number(2))),
      ]),
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.valueAt(0, 1, 0)).toBeCloseTo(3, 12);
  });

  it('[ISO-R002] validates AST structure before identifiers', () => {
    const mixed = expressionField({
      kind: 'binary',
      operator: '+',
      left: variable('w' as never),
      right: { kind: 'wat' },
    } as never);
    expect(mixed.ok).toBe(false);
    if (!mixed.ok) expect(mixed.diagnostics[0]?.code).toBe('ISO-E001');

    const badArguments = expressionField({ kind: 'call', name: 'foo', args: 'nope' } as never);
    expect(badArguments.ok).toBe(false);
    if (!badArguments.ok) expect(badArguments.diagnostics[0]?.code).toBe('ISO-E001');

    const mixedDefinition = definitionField(
      definition('BLOB', [
        functionProperty(variable('w' as never)),
        functionProperty({ kind: 'wat' } as never),
      ]),
    );
    expect(mixedDefinition.ok).toBe(false);
    if (!mixedDefinition.ok) expect(mixedDefinition.diagnostics[0]?.code).toBe('ISO-E001');
  });

  it('[ISO-R002] accepts shared expression nodes', () => {
    const shared = variable('x');
    const result = expressionField(binary('+', shared, shared));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.valueAt(2, 0, 0)).toBe(4);
  });
});
