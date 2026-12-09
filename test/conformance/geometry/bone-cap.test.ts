import { describe, expect, it } from 'vitest';

import { BONE_CAP, buildGeometry } from '../../../src/geometry/index.js';
import type { Frame } from '../../../src/ir/index.js';
import { stream, build, error, frame, segment, vertex } from './helpers.js';

const NO_BONE: Frame = {
  position: [0, 0, 0],
  orientation: [0, 0, 0, 1],
  scale: 1,
  color: [1, 1, 1, 1],
  weight: [0, 0, 0, 0],
};

describe('geometry bone cap', () => {
  it('[GEO-R008] stores bones in a Uint16Array within the v1 cap', () => {
    const buffers = build(
      stream(
        vertex(frame({ bone: BONE_CAP - 1 })),
        segment(frame({ position: [0, 0, 0], bone: 1 }), frame({ position: [2, 0, 0], bone: 2 })),
      ),
    );
    expect(buffers.bones).toBeInstanceOf(Uint16Array);
    expect(buffers.bones[0]).toBe(BONE_CAP - 1);
    expect([...buffers.bones.slice(1)]).toEqual([1, 2, 2, 1, 2, 1]);
  });

  it('[GEO-R008] omitted bones default to zero', () => {
    const buffers = build(stream(vertex(NO_BONE)));
    expect(buffers.bones[0]).toBe(0);
  });

  it('[GEO-R008] bone65536 exceeds the Uint16 representation ceiling', () => {
    expect(error(buildGeometry(stream(vertex(frame({ bone: BONE_CAP }))))).code).toBe('GEO-E004');
  });

  it('[GEO-R008] negative or fractional bone indices are GEO-E004', () => {
    for (const bone of [-1, 1.5]) {
      expect(error(buildGeometry(stream(vertex(frame({ bone }))))).code).toBe('GEO-E004');
    }
  });

  it('[GEO-R008] a non-number bone is GEO-E001', () => {
    const malformed = frame({ bone: '2' as unknown as number });
    expect(error(buildGeometry(stream(vertex(malformed)))).code).toBe('GEO-E001');
  });

  it('[GEO-R008] BLENDTO picks bones per interpolated frame with ties going to B', () => {
    const buffers = build(
      stream(
        segment(
          frame({ position: [0, 0, 0], bone: 1 }),
          frame({ position: [8, 0, 0], bone: 2 }),
          'BLENDTO',
        ),
      ),
    );
    expect([...buffers.bones.slice(0, 6)]).toEqual([1, 1, 1, 1, 1, 1]);
    expect([...buffers.bones.slice(18, 24)]).toEqual([1, 2, 2, 1, 2, 1]);
    expect([...buffers.bones.slice(24, 30)]).toEqual([2, 2, 2, 2, 2, 2]);
  });
});
