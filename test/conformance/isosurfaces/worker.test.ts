import { describe, expect, it } from 'vitest';

import {
  definitionField,
  expressionField,
  marchingCubes,
  primitiveField,
} from '../../../src/isosurfaces/index.js';
import { axisRange, definition, functionProperty, sphereExpression } from './helpers.js';

describe('isosurface core purity', () => {
  it('[ISO-R004] core is synchronous, pure, and adapter-free', () => {
    const primitive = primitiveField('sphere');
    expect(primitive.ok).toBe(true);
    if (!primitive.ok) return;
    const mesh = marchingCubes(primitive.value, 0);
    expect(mesh.ok).toBe(true);
    if (!mesh.ok) return;

    const expression = expressionField(sphereExpression());
    expect(expression.ok).toBe(true);
    if (!expression.ok) return;

    const lowered = definitionField(
      definition('BLOB', [axisRange('xyz', -2, 2, 5), functionProperty(sphereExpression())]),
    );
    expect(lowered.ok).toBe(true);
    if (!lowered.ok) return;

    const repeated = marchingCubes(primitive.value, 0);
    expect(repeated.ok).toBe(true);
    if (!repeated.ok) return;
    expect(repeated.value.positions).toEqual(mesh.value.positions);
    expect(repeated.value.normals).toEqual(mesh.value.normals);

    expect(typeof (mesh as { then?: unknown }).then).toBe('undefined');
    expect(typeof (primitive as { then?: unknown }).then).toBe('undefined');
    expect(typeof (lowered as { then?: unknown }).then).toBe('undefined');
  });

  it('[ISO-R004] returned field metadata cannot mutate core defaults', () => {
    const first = primitiveField('sphere');
    if (!first.ok) throw new Error('expected sphere');
    (first.value.bounds.min as unknown as number[])[0] = 99;
    (first.value.resolution as unknown as number[])[0] = 99;

    const second = primitiveField('sphere');
    if (!second.ok) throw new Error('expected sphere');
    expect(second.value.bounds).toEqual({ min: [-1.5, -1.5, -1.5], max: [1.5, 1.5, 1.5] });
    expect(second.value.resolution).toEqual([12, 12, 12]);

    const firstExpression = expressionField(sphereExpression());
    if (!firstExpression.ok) throw new Error('expected expression field');
    (firstExpression.value.bounds.max as unknown as number[])[0] = 99;
    (firstExpression.value.resolution as unknown as number[])[0] = 99;

    const secondExpression = expressionField(sphereExpression());
    if (!secondExpression.ok) throw new Error('expected expression field');
    expect(secondExpression.value.bounds).toEqual({ min: [-1, -1, -1], max: [1, 1, 1] });
    expect(secondExpression.value.resolution).toEqual([10, 10, 10]);
  });
});
