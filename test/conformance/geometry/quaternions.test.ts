import { describe, expect, it } from 'vitest';

import type { Quat } from '../../../src/ir/index.js';
import { multiply } from '../../../src/math/quaternions.js';
import { stream, build, frame, normal, segment, vertex } from './helpers.js';

const QX_45: Quat = [Math.sin(Math.PI / 8), 0, 0, Math.cos(Math.PI / 8)];
const QX_90: Quat = [Math.sin(Math.PI / 4), 0, 0, Math.cos(Math.PI / 4)];

function expectVec(actual: readonly number[], expected: readonly number[]): void {
  expect(actual).toHaveLength(expected.length);
  for (const [index, value] of expected.entries()) {
    expect(actual[index]).toBeCloseTo(value);
  }
}

describe('geometry quaternion convention', () => {
  it('[GEO-R004] vertex normals rotate the local Z axis by the frame quaternion', () => {
    const buffers = build(stream(vertex(frame({ orientation: QX_90 }))));
    expectVec(normal(buffers, 0), [0, -1, 0]);
  });

  it('[GEO-R004] composed quaternion rotations behave like a single rotation', () => {
    const composed = multiply(QX_45, QX_45) as Quat;
    const direct = build(stream(vertex(frame({ orientation: QX_90 }))));
    const chained = build(stream(vertex(frame({ orientation: composed }))));
    expectVec(normal(chained, 0), normal(direct, 0));
  });

  it('[GEO-R004] segment side vectors follow the frame quaternion', () => {
    const buffers = build(
      stream(
        segment(frame({ orientation: QX_90 }), frame({ orientation: QX_90, position: [2, 0, 0] })),
      ),
    );
    expectVec(normal(buffers, 0), [0, -1, 0]);
  });
});
