import { describe, expect, it } from 'vitest';

import { expressionField, marchingCubes, primitiveField } from '../../../src/isosurfaces/index.js';
import type { PrimitiveName, ScalarField, Vec3 } from '../../../src/isosurfaces/index.js';
import { binary, field, variable } from './helpers.js';

const H = 1e-5;

function numericGradient(fieldValue: ScalarField, point: Vec3): Vec3 {
  const [x, y, z] = point;
  return [
    (fieldValue.valueAt(x + H, y, z) - fieldValue.valueAt(x - H, y, z)) / (2 * H),
    (fieldValue.valueAt(x, y + H, z) - fieldValue.valueAt(x, y - H, z)) / (2 * H),
    (fieldValue.valueAt(x, y, z + H) - fieldValue.valueAt(x, y, z - H)) / (2 * H),
  ];
}

function expectClose(actual: Vec3, expected: Vec3, tolerance = 1e-5): void {
  for (let axis = 0; axis < 3; axis++) {
    expect(actual[axis] as number).toBeCloseTo(expected[axis] as number, 4);
    expect(Math.abs((actual[axis] as number) - (expected[axis] as number))).toBeLessThan(tolerance);
  }
}

describe('isosurface gradients and normals', () => {
  it('[ISO-R005] primitive gradients match finite differences', () => {
    const names: PrimitiveName[] = [
      'sphere',
      'torus',
      'roundcube',
      'icosahedron',
      'virus',
      'doubleGyroid',
    ];
    const points: Vec3[] = [
      [0.3, -0.2, 0.5],
      [0.2, 0.1, -0.4],
      [0.1, 0.25, 0.15],
    ];
    for (const name of names) {
      const result = primitiveField(name);
      if (!result.ok) throw new Error(`expected ${name}`);
      for (const point of points)
        expectClose(result.value.gradientAt(...point), numericGradient(result.value, point));
    }
  });

  it('[ISO-R005] expression fields use central differences', () => {
    const expression = binary(
      '+',
      binary(
        '+',
        binary('*', variable('x'), variable('x')),
        binary('*', variable('y'), variable('y')),
      ),
      binary('*', variable('z'), variable('z')),
    );
    const result = expressionField(expression);
    if (!result.ok) throw new Error('expected expression field');
    const point: Vec3 = [0.4, -0.3, 0.2];
    expectClose(result.value.gradientAt(...point), [0.8, -0.6, 0.4], 1e-4);
  });

  it('[ISO-R005] normals are outward', () => {
    const result = primitiveField('sphere');
    if (!result.ok) throw new Error('expected sphere');
    const mesh = marchingCubes(result.value, 0);
    if (!mesh.ok) throw new Error('expected mesh');
    const { positions, normals } = mesh.value;
    for (let index = 0; index < normals.length; index += 3) {
      const normal: Vec3 = [
        normals[index] as number,
        normals[index + 1] as number,
        normals[index + 2] as number,
      ];
      if (normal[0] === 0 && normal[1] === 0 && normal[2] === 0) continue;
      const position: Vec3 = [
        positions[index] as number,
        positions[index + 1] as number,
        positions[index + 2] as number,
      ];
      expect(
        normal[0] * position[0] + normal[1] * position[1] + normal[2] * position[2],
      ).toBeGreaterThan(0);
    }
  });

  it('[ISO-R005] a tiny non-zero gradient still produces a unit normal', () => {
    const tiny = field({
      valueAt: (x) => x,
      gradientAt: () => [1e-13, 0, 0],
      bounds: { min: [-1, -1, -1], max: [1, 1, 1] },
      resolution: [2, 2, 2],
    });
    const mesh = marchingCubes(tiny, 0);
    expect(mesh.ok).toBe(true);
    if (!mesh.ok) return;
    expect(mesh.value.normals.length).toBeGreaterThan(0);
    for (let index = 0; index < mesh.value.normals.length; index += 3) {
      expect(mesh.value.normals[index]).toBeCloseTo(-1, 6);
      expect(mesh.value.normals[index + 1]).toBeCloseTo(0, 6);
      expect(mesh.value.normals[index + 2]).toBeCloseTo(0, 6);
    }
  });

  it('[ISO-R005] zero gradients produce zero normals', () => {
    const zeroGradient = field({
      valueAt: (x) => x,
      gradientAt: () => [0, 0, 0],
      bounds: { min: [-1, -1, -1], max: [1, 1, 1] },
      resolution: [2, 2, 2],
    });
    const mesh = marchingCubes(zeroGradient, 0);
    expect(mesh.ok).toBe(true);
    if (!mesh.ok) return;
    for (const value of mesh.value.normals) expect(value).toBe(0);
  });

  it('[ISO-R005] reports a non-finite gradient as ISO-E004, not a zero normal', () => {
    const nonFiniteGradient = field({
      valueAt: (x) => x,
      gradientAt: () => [Number.NaN, 0, 0],
      bounds: { min: [-1, -1, -1], max: [1, 1, 1] },
      resolution: [2, 2, 2],
    });
    const mesh = marchingCubes(nonFiniteGradient, 0);
    expect(mesh.ok).toBe(false);
    if (!mesh.ok) expect(mesh.diagnostics[0]?.code).toBe('ISO-E004');
  });
});
