import type { IrExpression, IsoProperty, IsosurfaceDef } from '../../../src/ir/index.js';
import { primitiveField } from '../../../src/isosurfaces/index.js';
import type { PrimitiveName, ScalarField } from '../../../src/isosurfaces/index.js';

export function number(value: number): IrExpression {
  return { kind: 'number', value };
}

export function variable(name: 'x' | 'y' | 'z'): IrExpression {
  return { kind: 'variable', name };
}

export function binary(
  operator: '+' | '-' | '*' | '/' | '%' | '^',
  left: IrExpression,
  right: IrExpression,
): IrExpression {
  return { kind: 'binary', operator, left, right };
}

export function call(name: string, ...args: IrExpression[]): IrExpression {
  return { kind: 'call', name, args };
}

export function axisRange(
  axis: 'x' | 'y' | 'z' | 'xyz',
  min: number,
  max: number,
  resolution: number,
): IsoProperty {
  return { kind: 'axis-range', axis, min, max, resolution };
}

export function functionProperty(expression: IrExpression): IsoProperty {
  return { kind: 'function', expression };
}

export function definition(name: string, properties: readonly IsoProperty[]): IsosurfaceDef {
  return { kind: 'isosurface', name, properties };
}

export function icosahedronExpression(): IrExpression {
  const g = number((1 + Math.sqrt(5)) / 2);
  const term = (sign: '+' | '-', a: 'x' | 'y' | 'z', b: 'x' | 'y' | 'z'): IrExpression =>
    call('cos', binary(sign, variable(a), binary('*', g, variable(b))));
  const terms = [
    term('+', 'x', 'y'),
    term('-', 'x', 'y'),
    term('+', 'y', 'z'),
    term('-', 'y', 'z'),
    term('-', 'z', 'x'),
    term('+', 'z', 'x'),
  ];
  let sum = terms[0] as IrExpression;
  for (let index = 1; index < terms.length; index++) {
    sum = binary('+', sum, terms[index] as IrExpression);
  }
  return binary('-', sum, number(2));
}

export function sphereExpression(): IrExpression {
  return binary(
    '-',
    binary(
      '+',
      binary(
        '+',
        binary('*', variable('x'), variable('x')),
        binary('*', variable('y'), variable('y')),
      ),
      binary('*', variable('z'), variable('z')),
    ),
    number(1),
  );
}

export function field(
  overrides: Partial<ScalarField> & Pick<ScalarField, 'valueAt' | 'gradientAt'>,
): ScalarField {
  return {
    bounds: { min: [-1, -1, -1], max: [1, 1, 1] },
    resolution: [4, 4, 4],
    ...overrides,
  };
}

export function expectPrimitive(name: PrimitiveName): ScalarField {
  const result = primitiveField(name);
  if (!result.ok) throw new Error(`expected ${name} field`);
  return result.value;
}
