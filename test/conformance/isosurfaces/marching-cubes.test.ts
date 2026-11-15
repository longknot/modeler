import { describe, expect, it } from 'vitest';

import { marchingCubes, primitiveField } from '../../../src/isosurfaces/index.js';
import { definitionField } from '../../../src/isosurfaces/index.js';
import type { PrimitiveName } from '../../../src/isosurfaces/index.js';
import { expectPrimitive, field, sphereExpression } from './helpers.js';
import { axisRange, definition, functionProperty } from './helpers.js';

function sphereMesh(): { positions: Float32Array; normals: Float32Array } {
  const result = primitiveField('sphere');
  if (!result.ok) throw new Error('expected sphere field');
  const mesh = marchingCubes(result.value, 0);
  if (!mesh.ok) throw new Error(`expected sphere mesh: ${mesh.diagnostics[0]?.code}`);
  return mesh.value;
}

function vertexKey(positions: Float32Array, offset: number): string {
  return `${positions[offset]},${positions[offset + 1]},${positions[offset + 2]}`;
}

describe('marching tetrahedra extraction', () => {
  it('[ISO-R003] repeats extraction byte-identically', () => {
    const first = sphereMesh();
    const second = sphereMesh();
    expect(second.positions).toEqual(first.positions);
    expect(second.normals).toEqual(first.normals);

    const expression = definitionField(
      definition('BLOB', [axisRange('xyz', -2, 2, 6), functionProperty(sphereExpression())]),
    );
    if (!expression.ok) throw new Error('expected expression field');
    const third = marchingCubes(expression.value, 0);
    const fourth = marchingCubes(expression.value, 0);
    expect(third.ok && fourth.ok).toBe(true);
    if (third.ok && fourth.ok) {
      expect(third.value.positions).toEqual(fourth.value.positions);
      expect(third.value.normals).toEqual(fourth.value.normals);
    }
  });

  it('[ISO-R003] preserves cell and triangle order', () => {
    const calls: string[] = [];
    const custom = field({
      valueAt: (x, y, z) => {
        calls.push(`${x},${y},${z}`);
        return x;
      },
      gradientAt: () => [-1, 0, 0],
      bounds: { min: [-1, -1, -1], max: [1, 1, 1] },
      resolution: [2, 2, 2],
    });
    const result = marchingCubes(custom, 0);
    expect(result.ok).toBe(true);
    expect(calls[0]).toBe('-1,-1,-1');
    expect(calls[1]).toBe('0,-1,-1');
    expect(calls.at(-1)).toBe('1,1,1');
    expect(calls).toHaveLength(27);
  });

  it('[ISO-R003] emits cells in ascending axis order', () => {
    const twoCells = field({
      valueAt: (x) => x * x - 1,
      gradientAt: (x) => [2 * x, 0, 0],
      bounds: { min: [-2, -2, -2], max: [2, 2, 2] },
      resolution: [2, 1, 1],
    });
    const result = marchingCubes(twoCells, 0);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const means: number[] = [];
    const { positions } = result.value;
    for (let triangle = 0; triangle < positions.length; triangle += 9) {
      means.push(
        ((positions[triangle] as number) +
          (positions[triangle + 3] as number) +
          (positions[triangle + 6] as number)) /
          3,
      );
    }
    const firstPositive = means.findIndex((mean) => mean > 0);
    expect(firstPositive).toBeGreaterThan(0);
    expect(means.slice(0, firstPositive).every((mean) => mean < 0)).toBe(true);
    expect(means.slice(firstPositive).every((mean) => mean > 0)).toBe(true);
  });

  it('[ISO-R003] does not share mutable state between fields', () => {
    const firstField = primitiveField('sphere');
    const secondField = primitiveField('torus');
    if (!firstField.ok || !secondField.ok) throw new Error('expected fields');
    const first = marchingCubes(firstField.value, 0);
    const second = marchingCubes(secondField.value, 0);
    const firstAgain = marchingCubes(firstField.value, 0);
    expect(first.ok && second.ok && firstAgain.ok).toBe(true);
    if (first.ok && second.ok && firstAgain.ok) {
      expect(firstAgain.value.positions).toEqual(first.value.positions);
      expect(second.value.positions.length).not.toBe(first.value.positions.length);
    }
  });

  it('[ISO-R006] primitive meshes are watertight with opposite edge directions', () => {
    const names: PrimitiveName[] = [
      'sphere',
      'torus',
      'roundcube',
      'icosahedron',
      'virus',
      'doubleGyroid',
    ];
    for (const name of names) {
      const mesh = marchingCubes(expectPrimitive(name), 0);
      if (!mesh.ok) throw new Error(`expected ${name} mesh: ${mesh.diagnostics[0]?.code}`);
      const { positions, normals } = mesh.value;
      expect(positions.length).toBeGreaterThan(0);
      expect(positions.length % 9).toBe(0);
      for (const value of positions) expect(Number.isFinite(value)).toBe(true);
      for (const value of normals) expect(Number.isFinite(value)).toBe(true);

      const directed = new Map<string, number>();
      const undirected = new Map<string, number>();
      const normalByIdentity = new Map<string, string>();
      const positionAt = (index: number): number => positions[index] ?? 0;
      for (let triangle = 0; triangle < positions.length; triangle += 9) {
        const a = [
          positionAt(triangle),
          positionAt(triangle + 1),
          positionAt(triangle + 2),
        ] as const;
        const b = [
          positionAt(triangle + 3),
          positionAt(triangle + 4),
          positionAt(triangle + 5),
        ] as const;
        const c = [
          positionAt(triangle + 6),
          positionAt(triangle + 7),
          positionAt(triangle + 8),
        ] as const;
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
        const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
        const nx = u[1] * v[2] - u[2] * v[1];
        const ny = u[2] * v[0] - u[0] * v[2];
        const nz = u[0] * v[1] - u[1] * v[0];
        expect(nx * nx + ny * ny + nz * nz).toBeGreaterThan(0);

        const vertices = [0, 3, 6].map((offset) => vertexKey(positions, triangle + offset));
        for (let index = 0; index < 3; index++) {
          const a = vertices[index] as string;
          const b = vertices[(index + 1) % 3] as string;
          if (a === b) continue;
          directed.set(`${a}>${b}`, (directed.get(`${a}>${b}`) ?? 0) + 1);
          const key = a < b ? `${a}|${b}` : `${b}|${a}`;
          undirected.set(key, (undirected.get(key) ?? 0) + 1);
        }
        for (const offset of [0, 3, 6]) {
          const identity = vertices[offset / 3] as string;
          const normal = [
            normals[triangle + offset],
            normals[triangle + offset + 1],
            normals[triangle + offset + 2],
          ].join(',');
          const prior = normalByIdentity.get(identity);
          if (prior === undefined) normalByIdentity.set(identity, normal);
          else expect(normal).toBe(prior);
        }
      }
      for (const [edge, count] of undirected) {
        expect(count).toBe(2);
        const [a, b] = edge.split('|') as [string, string];
        expect(directed.get(`${a}>${b}`)).toBe(1);
        expect(directed.get(`${b}>${a}`)).toBe(1);
      }
    }
  });

  it('[ISO-R006] orientation is invariant under uniform rescaling', () => {
    const sphere = primitiveField('sphere');
    if (!sphere.ok) throw new Error('expected sphere');
    const scale = 1e-7;
    const extent = 1.5 * scale;
    const scaled = field({
      valueAt: (x, y, z) => sphere.value.valueAt(x / scale, y / scale, z / scale),
      gradientAt: (x, y, z) => {
        const g = sphere.value.gradientAt(x / scale, y / scale, z / scale);
        return [g[0] / scale, g[1] / scale, g[2] / scale];
      },
      bounds: { min: [-extent, -extent, -extent], max: [extent, extent, extent] },
      resolution: [12, 12, 12],
    });
    const result = marchingCubes(scaled, 0);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { positions } = result.value;
    expect(positions.length).toBeGreaterThan(0);
    const directed = new Map<string, number>();
    const undirected = new Map<string, number>();
    for (let triangle = 0; triangle < positions.length; triangle += 9) {
      const vertices = [0, 3, 6].map((offset) => vertexKey(positions, triangle + offset));
      for (let index = 0; index < 3; index++) {
        const a = vertices[index] as string;
        const b = vertices[(index + 1) % 3] as string;
        if (a === b) continue;
        directed.set(`${a}>${b}`, (directed.get(`${a}>${b}`) ?? 0) + 1);
        const key = a < b ? `${a}|${b}` : `${b}|${a}`;
        undirected.set(key, (undirected.get(key) ?? 0) + 1);
      }
    }
    for (const [edge, count] of undirected) {
      expect(count).toBe(2);
      const [a, b] = edge.split('|') as [string, string];
      expect(directed.get(`${a}>${b}`)).toBe(1);
      expect(directed.get(`${b}>${a}`)).toBe(1);
    }
  });

  it('[ISO-R006] reports thrown field evaluation as ISO-E004', () => {
    const valueThrows = field({
      valueAt: () => {
        throw new Error('value boom');
      },
      gradientAt: () => [0, 0, 0],
    });
    const valueResult = marchingCubes(valueThrows, 0);
    expect(valueResult.ok).toBe(false);
    if (!valueResult.ok) expect(valueResult.diagnostics[0]?.code).toBe('ISO-E004');

    const gradientThrows = field({
      valueAt: (x) => x,
      gradientAt: () => {
        throw new Error('gradient boom');
      },
    });
    const gradientResult = marchingCubes(gradientThrows, 0);
    expect(gradientResult.ok).toBe(false);
    if (!gradientResult.ok) expect(gradientResult.diagnostics[0]?.code).toBe('ISO-E004');
  });

  it('[ISO-R006] emits no triangles without a sign change', () => {
    const solid = field({
      valueAt: () => 1,
      gradientAt: () => [0, 0, 0],
      bounds: { min: [-1, -1, -1], max: [1, 1, 1] },
      resolution: [2, 2, 2],
    });
    const result = marchingCubes(solid, 0);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.positions).toHaveLength(0);
      expect(result.value.normals).toHaveLength(0);
    }
  });

  it('[ISO-R006] skips coincident-identity triangles', () => {
    const planar = field({
      valueAt: (x) => x,
      gradientAt: () => [-1, 0, 0],
      bounds: { min: [-1, -1, -1], max: [1, 1, 1] },
      resolution: [2, 2, 2],
    });
    const result = marchingCubes(planar, 0);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { positions } = result.value;
    for (let triangle = 0; triangle < positions.length; triangle += 9) {
      const vertices = [0, 3, 6].map((offset) => vertexKey(positions, triangle + offset));
      expect(new Set(vertices).size).toBe(3);
    }
  });

  it('[ISO-R006] orients non-zero-area triangles from inside to outside', () => {
    const planar = field({
      valueAt: (x) => x,
      gradientAt: () => [1, 0, 0],
      bounds: { min: [-1, -1, -1], max: [1, 1, 1] },
      resolution: [2, 2, 2],
    });
    const result = marchingCubes(planar, 0);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { positions } = result.value;
    expect(positions.length).toBeGreaterThan(0);
    let checked = 0;
    for (let triangle = 0; triangle < positions.length; triangle += 9) {
      const vertex = (offset: number): [number, number, number] => [
        positions[triangle + offset] as number,
        positions[triangle + offset + 1] as number,
        positions[triangle + offset + 2] as number,
      ];
      const v0 = vertex(0);
      const v1 = vertex(3);
      const v2 = vertex(6);
      const e1: [number, number, number] = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]];
      const e2: [number, number, number] = [v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2]];
      const cross: [number, number, number] = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];
      if (Math.hypot(cross[0], cross[1], cross[2]) <= 1e-12) continue;
      // `valueAt = x` is inside for x > 0, so outward points toward negative x.
      expect(cross[0]).toBeLessThanOrEqual(1e-12);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('[ISO-R006] shares bit-identical vertices across cells', () => {
    const { positions, normals } = sphereMesh();
    const identity = new Map<string, string>();
    for (let triangle = 0; triangle < positions.length; triangle += 9) {
      for (const offset of [0, 3, 6]) {
        const key = vertexKey(positions, triangle + offset);
        const normal = `${normals[triangle + offset]},${normals[triangle + offset + 1]},${normals[triangle + offset + 2]}`;
        const prior = identity.get(key);
        if (prior === undefined) identity.set(key, normal);
        else expect(normal).toBe(prior);
      }
    }
  });

  it('[ISO-R006] reports non-finite samples and Float32 overflow as ISO-E004', () => {
    const nanField = field({ valueAt: () => Number.NaN, gradientAt: () => [0, 0, 0] });
    const nan = marchingCubes(nanField, 0);
    expect(nan.ok).toBe(false);
    if (!nan.ok) expect(nan.diagnostics[0]?.code).toBe('ISO-E004');

    const overflow = marchingCubes(
      field({
        valueAt: (x) => 1e39 - x,
        gradientAt: () => [-1, 0, 0],
        bounds: { min: [-1e39, -1, -1], max: [1e39, 1, 1] },
        resolution: [2, 1, 1],
      }),
      0,
    );
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) expect(overflow.diagnostics[0]?.code).toBe('ISO-E004');
  });

  it('[ISO-R006] rejects malformed scalar fields as ISO-E003', () => {
    const malformed = [
      field({ valueAt: () => 0, gradientAt: () => [0, 0, 0], resolution: [0, 1, 1] }),
      field({
        valueAt: () => 0,
        gradientAt: () => [0, 0, 0],
        bounds: { min: [1, -1, -1], max: [1, 1, 1] },
      }),
      { valueAt: () => 0, gradientAt: () => [0, 0, 0] } as never,
    ];
    for (const candidate of malformed) {
      const result = marchingCubes(candidate, 0);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.diagnostics[0]?.code).toBe('ISO-E003');
    }
    const nonFiniteIso = marchingCubes(sphereMeshField(), Number.NaN);
    expect(nonFiniteIso.ok).toBe(false);
    if (!nonFiniteIso.ok) expect(nonFiniteIso.diagnostics[0]?.code).toBe('ISO-E003');
  });
});

function sphereMeshField() {
  const result = primitiveField('sphere');
  if (!result.ok) throw new Error('expected sphere field');
  return result.value;
}
