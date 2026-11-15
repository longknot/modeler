import { describe, expect, it } from 'vitest';

import { buildGeometry } from '../../../src/geometry/index.js';
import type { GeometryBuffers } from '../../../src/geometry/index.js';
import type { CommandStream, Frame, IsosurfaceDef } from '../../../src/ir/index.js';
import { definitionField, marchingCubes } from '../../../src/isosurfaces/index.js';
import {
  axisRange,
  definition,
  functionProperty,
  icosahedronExpression,
  sphereExpression,
} from './helpers.js';

const BLOB: IsosurfaceDef = definition('BLOB', [
  axisRange('xyz', -2, 2, 5),
  functionProperty(sphereExpression()),
]);

function baseFrame(overrides: Partial<Frame> = {}): Frame {
  return {
    position: [0, 0, 0],
    orientation: [0, 0, 0, 1],
    scale: 1,
    color: [1, 1, 1, 1],
    weight: [0, 0, 0, 0],
    bone: 0,
    ...overrides,
  };
}

function isoStream(frame: Frame, name = 'BLOB'): CommandStream {
  return { irVersion: 1, commands: [{ kind: 'isosurface', name, frame }] };
}

function build(stream: CommandStream, isosurfaces: readonly IsosurfaceDef[]): GeometryBuffers {
  const result = buildGeometry(stream, { isosurfaces });
  if (!result.ok) throw new Error(`expected geometry: ${result.diagnostics[0]?.code}`);
  return result.buffers;
}

describe('geometry isosurface instances', () => {
  it('[GEO-R009] transforms and appends isosurface instances', () => {
    const frame = baseFrame({
      position: [10, 0, 0],
      color: [0.5, 0.25, 0.1, 1],
      weight: [1, 2, 3, 4],
      bone: 3,
    });
    const buffers = build(isoStream(frame), [BLOB]);
    expect(buffers.bones.length).toBeGreaterThan(0);
    for (let index = 0; index < buffers.bones.length; index++) {
      expect(buffers.bones[index]).toBe(3);
      expect(buffers.positions[index * 4]).toBeGreaterThanOrEqual(9);
      expect(buffers.positions[index * 4]).toBeLessThanOrEqual(11);
      expect(buffers.colors[index * 4]).toBeCloseTo(0.5, 6);
      expect(buffers.colors[index * 4 + 1]).toBeCloseTo(0.25, 6);
      expect(buffers.colors[index * 4 + 2]).toBeCloseTo(0.1, 6);
      expect(buffers.colors[index * 4 + 3]).toBeCloseTo(1, 6);
      expect([
        buffers.weights[index * 4],
        buffers.weights[index * 4 + 1],
        buffers.weights[index * 4 + 2],
        buffers.weights[index * 4 + 3],
      ]).toEqual([1, 2, 3, 4]);
    }
  });

  it('[GEO-R009] flips winding and normals for negative scale', () => {
    const positive = build(isoStream(baseFrame()), [BLOB]);
    const negative = build(isoStream(baseFrame({ scale: -1 })), [BLOB]);
    expect(negative.bones.length).toBe(positive.bones.length);
    const positionKey = (buffer: Float32Array, index: number, negate: boolean): string => {
      const values = [0, 1, 2].map((axis) =>
        ((buffer[index * 4 + axis] as number) * (negate ? -1 : 1)).toFixed(5),
      );
      return values.join(',');
    };
    const normalKey = (buffer: Float32Array, index: number, negate: boolean): string => {
      const values = [0, 1, 2].map((axis) =>
        ((buffer[index * 3 + axis] as number) * (negate ? -1 : 1)).toFixed(5),
      );
      return values.join(',');
    };
    const positivePositions = Array.from({ length: positive.bones.length }, (_, index) =>
      positionKey(positive.positions, index, false),
    ).sort();
    const negativePositions = Array.from({ length: negative.bones.length }, (_, index) =>
      positionKey(negative.positions, index, true),
    ).sort();
    expect(negativePositions).toEqual(positivePositions);
    const positiveNormals = Array.from({ length: positive.bones.length }, (_, index) =>
      normalKey(positive.normals, index, false),
    ).sort();
    const negativeNormals = Array.from({ length: negative.bones.length }, (_, index) =>
      normalKey(negative.normals, index, true),
    ).sort();
    expect(negativeNormals).toEqual(positiveNormals);
    for (let triangle = 0; triangle < negative.positions.length; triangle += 12) {
      const p = (offset: number): [number, number, number] => [
        negative.positions[triangle + offset] as number,
        negative.positions[triangle + offset + 1] as number,
        negative.positions[triangle + offset + 2] as number,
      ];
      const [p0, p1, p2] = [p(0), p(4), p(8)];
      const cross = [
        (p1[1] - p0[1]) * (p2[2] - p0[2]) - (p1[2] - p0[2]) * (p2[1] - p0[1]),
        (p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2]),
        (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]),
      ];
      if (Math.hypot(...cross) < 1e-12) continue;
      const normalOffset = (triangle / 12) * 9;
      const n = (offset: number): [number, number, number] => [
        negative.normals[normalOffset + offset] as number,
        negative.normals[normalOffset + offset + 1] as number,
        negative.normals[normalOffset + offset + 2] as number,
      ];
      const [n0, n1, n2] = [n(0), n(3), n(6)];
      const sum = [n0[0] + n1[0] + n2[0], n0[1] + n1[1] + n2[1], n0[2] + n1[2] + n2[2]];
      expect(
        (cross[0] as number) * (sum[0] as number) +
          (cross[1] as number) * (sum[1] as number) +
          (cross[2] as number) * (sum[2] as number),
      ).toBeGreaterThanOrEqual(0);
    }
  });

  it('[GEO-R009] preserves the extracted global orientation', () => {
    const definitionWithSharpNormals = definition('ICOSA', [
      axisRange('xyz', -5.1, 5.1, 12),
      functionProperty(icosahedronExpression()),
    ]);
    const field = definitionField(definitionWithSharpNormals);
    if (!field.ok) throw new Error(`expected field: ${field.diagnostics[0]?.code}`);
    const extracted = marchingCubes(field.value, 0);
    if (!extracted.ok) throw new Error(`expected mesh: ${extracted.diagnostics[0]?.code}`);

    const buffers = build(isoStream(baseFrame(), 'ICOSA'), [definitionWithSharpNormals]);
    expect(buffers.positions.length).toBe((extracted.value.positions.length / 3) * 4);
    for (let vertex = 0; vertex < buffers.positions.length / 4; vertex++) {
      for (let axis = 0; axis < 3; axis++) {
        expect(buffers.positions[vertex * 4 + axis]).toBeCloseTo(
          extracted.value.positions[vertex * 3 + axis] as number,
          6,
        );
        expect(buffers.normals[vertex * 3 + axis]).toBeCloseTo(
          extracted.value.normals[vertex * 3 + axis] as number,
          6,
        );
      }
    }

    const directed = new Map<string, number>();
    const undirected = new Map<string, number>();
    const key = (index: number): string => {
      const offset = index * 4;
      return `${buffers.positions[offset]},${buffers.positions[offset + 1]},${buffers.positions[offset + 2]}`;
    };
    for (let triangle = 0; triangle < buffers.positions.length / 4; triangle += 3) {
      for (let edge = 0; edge < 3; edge++) {
        const a = key(triangle + edge);
        const b = key(triangle + ((edge + 1) % 3));
        if (a === b) continue;
        directed.set(`${a}>${b}`, (directed.get(`${a}>${b}`) ?? 0) + 1);
        const undirectedKey = a < b ? `${a}|${b}` : `${b}|${a}`;
        undirected.set(undirectedKey, (undirected.get(undirectedKey) ?? 0) + 1);
      }
    }
    let paired = 0;
    for (const [edge, count] of undirected) {
      if (count === 1) continue;
      expect(count).toBe(2);
      const [a, b] = edge.split('|') as [string, string];
      expect(directed.get(`${a}>${b}`)).toBe(1);
      expect(directed.get(`${b}>${a}`)).toBe(1);
      paired++;
    }
    expect(paired).toBeGreaterThan(0);
  });

  it('[GEO-R009] reverses every triangle for a negative scale', () => {
    const definitionWithSharpNormals = definition('ICOSA', [
      axisRange('xyz', -5.1, 5.1, 12),
      functionProperty(icosahedronExpression()),
    ]);
    const field = definitionField(definitionWithSharpNormals);
    if (!field.ok) throw new Error(`expected field: ${field.diagnostics[0]?.code}`);
    const extracted = marchingCubes(field.value, 0);
    if (!extracted.ok) throw new Error(`expected mesh: ${extracted.diagnostics[0]?.code}`);
    const buffers = build(isoStream(baseFrame({ scale: -1 }), 'ICOSA'), [
      definitionWithSharpNormals,
    ]);

    const local = (vertex: number, axis: number): number =>
      extracted.value.positions[vertex * 3 + axis] as number;
    const transformed = (vertex: number, axis: number): number =>
      buffers.positions[vertex * 4 + axis] as number;
    const triangleCount = extracted.value.positions.length / 9;
    for (let triangle = 0; triangle < triangleCount; triangle++) {
      const base = triangle * 3;
      for (let axis = 0; axis < 3; axis++) {
        expect(transformed(base, axis)).toBeCloseTo(-local(base, axis), 6);
        expect(transformed(base + 1, axis)).toBeCloseTo(-local(base + 2, axis), 6);
        expect(transformed(base + 2, axis)).toBeCloseTo(-local(base + 1, axis), 6);
      }
    }
  });

  it('[GEO-R009] reports missing isosurface definitions as ISO-E005', () => {
    const missing = buildGeometry(isoStream(baseFrame()));
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.diagnostics[0]).toMatchObject({ code: 'ISO-E005', commandIndex: 0 });
    }
    const unknown = buildGeometry(isoStream(baseFrame(), 'NOPE'), { isosurfaces: [BLOB] });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      expect(unknown.diagnostics[0]).toMatchObject({ code: 'ISO-E005', commandIndex: 0 });
    }
  });

  it('[GEO-R009] preserves extraction diagnostics with command indices', () => {
    const broken = definition('BLOB', [
      axisRange('xyz', -1, 1, 3),
      functionProperty({
        kind: 'binary',
        operator: '/',
        left: { kind: 'number', value: 1 },
        right: { kind: 'number', value: 0 },
      }),
    ]);
    const stream: CommandStream = {
      irVersion: 1,
      commands: [
        { kind: 'vertex', frame: baseFrame() },
        { kind: 'isosurface', name: 'BLOB', frame: baseFrame() },
      ],
    };
    const result = buildGeometry(stream, { isosurfaces: [broken] });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.diagnostics[0]).toMatchObject({ code: 'ISO-E004', commandIndex: 1 });
      expect(result.buffers).toBeNull();
    }
  });

  it('[GEO-R009] skips zero-scale instances after validation', () => {
    const skipped = build(isoStream(baseFrame({ scale: 0 })), [BLOB]);
    expect(skipped.bones).toHaveLength(0);

    const invalid = definition('BLOB', [axisRange('xyz', -1, 1, 3)]);
    const result = buildGeometry(isoStream(baseFrame({ scale: 0 })), { isosurfaces: [invalid] });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.diagnostics[0]).toMatchObject({ code: 'ISO-E001', commandIndex: 0 });
    }
  });

  it('[GEO-R009] uses the last duplicate definition', () => {
    const invalid = definition('BLOB', [axisRange('xyz', -1, 1, 3)]);
    const buffers = build(isoStream(baseFrame()), [invalid, BLOB]);
    expect(buffers.bones.length).toBeGreaterThan(0);
  });

  it('[GEO-R009] rejects malformed options as GEO-E001', () => {
    const result = buildGeometry(isoStream(baseFrame()), {
      isosurfaces: 'nope',
    } as never);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('GEO-E001');
  });
});
