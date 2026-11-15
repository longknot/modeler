import { describe, expect, it } from 'vitest';

import { ExportError, exportSTL } from '../../../src/export/index.js';
import type { GeometryBuffers } from '../../../src/geometry/index.js';
import { geometry } from './helpers.js';

function expectCode(run: () => unknown, code: string): void {
  let caught: unknown;
  try {
    run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ExportError);
  expect((caught as ExportError).code).toBe(code);
}

function withPosition(value: number): GeometryBuffers {
  const buffers = geometry([
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
  ]);
  buffers.positions[0] = value;
  return buffers;
}

describe('STL non-finite rejection', () => {
  it('[EXP-R004] rejects NaN vertices with EXP-E001', () => {
    expectCode(() => exportSTL(withPosition(Number.NaN)), 'EXP-E001');
  });

  it('[EXP-R004] rejects positive infinity with EXP-E001', () => {
    expectCode(() => exportSTL(withPosition(Number.POSITIVE_INFINITY)), 'EXP-E001');
  });

  it('[EXP-R004] rejects negative infinity with EXP-E001', () => {
    expectCode(() => exportSTL(withPosition(Number.NEGATIVE_INFINITY)), 'EXP-E001');
  });

  it('[EXP-R004] rejects a non-finite y component', () => {
    const buffers = geometry([
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ]);
    buffers.positions[1] = Number.NaN;
    expectCode(() => exportSTL(buffers), 'EXP-E001');
  });

  it('[EXP-R004] rejects a non-finite z component in a later vertex', () => {
    const buffers = geometry([
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ]);
    buffers.positions[10] = Number.POSITIVE_INFINITY;
    expectCode(() => exportSTL(buffers), 'EXP-E001');
  });

  it('[EXP-R004] rejects a non-finite stored w component', () => {
    const buffers = geometry([
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ]);
    buffers.positions[3] = Number.NaN;
    expectCode(() => exportSTL(buffers), 'EXP-E001');
  });

  it('[EXP-R004] rejects a position buffer that is not a multiple of 12 floats', () => {
    const buffers = geometry([
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ]);
    const malformed: GeometryBuffers = { ...buffers, positions: new Float32Array(8) };
    expectCode(() => exportSTL(malformed), 'EXP-E001');
  });
});
