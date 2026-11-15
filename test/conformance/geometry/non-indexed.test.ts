import { describe, expect, it } from 'vitest';

import { stream, build, frame, segment, vertex, vertexCount } from './helpers.js';

describe('non-indexed geometry buffers', () => {
  it('[GEO-R006] every buffer has one entry per emitted vertex tuple', () => {
    const buffers = build(
      stream(
        vertex(frame({ position: [1, 1, 1] })),
        segment(frame({ position: [0, 0, 0] }), frame({ position: [2, 0, 0] })),
        segment(frame({ position: [2, 0, 0] }), frame({ position: [4, 0, 0] }), 'BLENDTO'),
      ),
    );
    const count = vertexCount(buffers);
    expect(count).toBe(1 + 6 + 8 * 6);
    expect(buffers.positions).toHaveLength(count * 4);
    expect(buffers.normals).toHaveLength(count * 3);
    expect(buffers.colors).toHaveLength(count * 4);
    expect(buffers.weights).toHaveLength(count * 4);
    expect(buffers.bones).toHaveLength(count);
  });

  it('[GEO-R006] no index buffer is produced in v1', () => {
    const buffers = build(
      stream(segment(frame({ position: [0, 0, 0] }), frame({ position: [2, 0, 0] }))),
    );
    expect(Object.keys(buffers).sort()).toEqual(
      ['bones', 'colors', 'normals', 'positions', 'weights'].sort(),
    );
  });
});
