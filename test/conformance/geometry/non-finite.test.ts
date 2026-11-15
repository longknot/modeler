import { describe, expect, it } from 'vitest';

import { buildGeometry } from '../../../src/geometry/index.js';
import { stream, build, error, frame, segment, vertex } from './helpers.js';

describe('non-finite geometry rejection', () => {
  it('[GEO-R007] rejects NaN and Infinity coordinates with GEO-E003', () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const commands = stream(vertex(frame({ position: [value, 0, 0] })));
      expect(error(buildGeometry(commands)).code).toBe('GEO-E003');
    }
  });

  it('[GEO-R007] rejects non-finite orientation, scale, colour, and weight', () => {
    const cases = [
      frame({ orientation: [Number.NaN, 0, 0, 1] }),
      frame({ scale: Number.POSITIVE_INFINITY }),
      frame({ color: [0, Number.NaN, 0, 1] }),
      frame({ weight: [0, 0, Number.POSITIVE_INFINITY, 0] }),
    ];
    for (const value of cases) {
      expect(error(buildGeometry(stream(vertex(value)))).code).toBe('GEO-E003');
    }
  });

  it('[GEO-R007] rejects a computed non-finite normal instead of clamping', () => {
    const degenerate = frame({ orientation: [0, 0, 0, 0] });
    expect(error(buildGeometry(stream(vertex(degenerate)))).code).toBe('GEO-E003');

    const overflow = frame({ position: [1e300, 0, 0] });
    expect(error(buildGeometry(stream(vertex(overflow)))).code).toBe('GEO-E003');
  });

  it('[GEO-R007] skips zero-length segments deterministically', () => {
    const point = frame({ position: [1, 2, 3] });
    expect(build(stream(segment(point, point))).bones).toHaveLength(0);
    expect(build(stream(segment(point, point, 'BLENDTO'))).bones).toHaveLength(0);
  });

  it('[GEO-R007] an empty stream yields empty buffers', () => {
    const buffers = build(stream());
    expect(buffers.bones).toHaveLength(0);
    expect(buffers.positions).toHaveLength(0);
    expect(buffers.normals).toHaveLength(0);
  });

  it('[GEO-R007] rejects non-finite segment geometry', () => {
    const commands = stream(
      segment(frame({ position: [0, 0, 0] }), frame({ position: [Number.NaN, 0, 0] })),
    );
    expect(error(buildGeometry(commands)).code).toBe('GEO-E003');
  });
});
