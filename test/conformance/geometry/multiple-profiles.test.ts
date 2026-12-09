import { describe, expect, it } from 'vitest';

import { buildGeometry } from '../../../src/geometry/index.js';
import type { CommandStream, Frame, LineProfile } from '../../../src/ir/index.js';
import { geometry, geometryError } from './linerule-helpers.js';

const frame = (z: number): Frame => ({
  position: [0, 0, z],
  orientation: [0, 0, 0, 1],
  scale: 1,
  color: [0, 0, 0, 0],
  weight: [0, 0, 0, 0],
});

const point = (x: number, y: number) => ({
  position: [x, y, 0] as const,
  normal: [0, 0, 1] as const,
  color: [0, 0, 0, 0] as const,
  weight: [0, 0, 0, 0] as const,
});

function profile(points: number, closed: boolean, cap: boolean): LineProfile {
  const values = Array.from({ length: points }, (_, index) => {
    const angle = (index / points) * Math.PI * 2;
    return point(Math.cos(angle), Math.sin(angle));
  });
  return { points: values, closed, cap };
}

function build(stream: CommandStream) {
  return buildGeometry(stream);
}

describe('multiple line profiles in geometry', () => {
  it('[GEO-R022] selects named profiles and falls back to the default', () => {
    const selected = geometry(`
      startshape START
      linerule DEFAULT
      rule START {
        MOVETO { z -1 }
        LINETO(ROUND) { z 0.5 }
        LINETO(SQUARE) { z 0.5 }
      }
      rule DEFAULT { VERTEX { x 1 } VERTEX { y 1 } }
      rule ROUND { VERTEX { x 1 } VERTEX { y 1 } VERTEX { x -1 } VERTEX { y -1 } }
      rule SQUARE { VERTEX { x 1 } VERTEX { y 1 } VERTEX { x -1 } }
    `);
    expect(selected.positions).toHaveLength((18 + 12) * 4);

    expect(
      geometry(`
        startshape START
        linerule DEFAULT
        rule START { MOVETO { z -1 } LINETO { z 1 } }
        rule DEFAULT { VERTEX { x 1 } VERTEX { y 1 } VERTEX { x -1 } VERTEX { y -1 } }
      `).positions,
    ).toHaveLength(18 * 4);

    expect(
      geometry(`
        startshape START
        rule START { MOVETO { z -1 } LINETO(PROFILE) { z 1 } }
        rule PROFILE { VERTEX { x 1 } VERTEX { y 1 } VERTEX { x -1 } VERTEX { y -1 } }
      `).positions,
    ).toHaveLength(18 * 4);
  });

  it('[GEO-R022] rejects missing or misplaced named profiles in direct streams', () => {
    const missing = build({
      irVersion: 1,
      commands: [
        { kind: 'segment', command: 'LINETO', profile: 'ROUND', from: frame(0), to: frame(1) },
      ],
      lineProfiles: {},
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.diagnostics[0]?.code).toBe('GEO-E005');

    const misplaced = build({
      irVersion: 1,
      commands: [
        { kind: 'segment', command: 'BLENDTO', profile: 'ROUND', from: frame(0), to: frame(1) },
      ],
      lineProfiles: { ROUND: profile(4, false, false) },
    });
    expect(misplaced.ok).toBe(false);
    if (!misplaced.ok) expect(misplaced.diagnostics[0]?.code).toBe('GEO-E005');

    for (const field of ['position', 'normal', 'color', 'weight'] as const) {
      const size = field === 'position' || field === 'normal' ? 3 : 4;
      const badPoint = {
        ...point(1, 0),
        [field]: Array.from({ length: size }, () => Number.NaN),
      };
      const nonFinite = build({
        irVersion: 1,
        commands: [
          {
            kind: 'segment',
            command: 'LINETO',
            profile: 'ROUND',
            from: frame(0),
            to: frame(1),
          },
        ],
        lineProfiles: {
          ROUND: { points: [badPoint, point(0, 1)], closed: false, cap: false },
        },
      });
      expect(nonFinite.ok).toBe(false);
      if (!nonFinite.ok) expect(nonFinite.diagnostics[0]?.code).toBe('GEO-E005');
    }

    const unusedCap = build({
      irVersion: 1,
      commands: [{ kind: 'segment', command: 'LINETO', from: frame(0), to: frame(1) }],
      lineProfile: profile(4, false, false),
      lineProfiles: { UNUSED: profile(4, true, true) },
    });
    expect(unusedCap.ok).toBe(true);
  });

  it('[GEO-R015] caps explicit-selector paths without a global linerule', () => {
    expect(
      geometry(`
        startshape START
        rule START { MOVETO { z -1 } LINETO(ROUND) { z 1 } }
        rule ROUND {
          VERTEX { x 1 } VERTEX { y 1 } VERTEX { x -1 } VERTEX { y -1 }
          CLOSE CAP
        }
      `).positions,
    ).toHaveLength(36 * 4);
  });

  it('[GEO-R023] suppresses caps for mixed-profile paths and honors each profile', () => {
    expect(
      geometry(`
        startshape START
        linerule DEFAULT
        rule START {
          MOVETO { z -1 }
          LINETO(ROUND) { z 1 }
          LINETO(SQUARE) { z 1 }
        }
        rule DEFAULT { VERTEX { x 1 } VERTEX { y 1 } }
        rule ROUND {
          VERTEX { x 1 } VERTEX { y 1 } VERTEX { x -1 } VERTEX { y -1 }
          CLOSE CAP
        }
        rule SQUARE {
          VERTEX { x 1 } VERTEX { y 1 } VERTEX { x -1 } VERTEX { y -1 }
          CLOSE CAP
        }
      `).positions,
    ).toHaveLength(48 * 4);

    expect(
      geometry(`
        startshape START
        linerule DEFAULT
        rule START {
          MOVETO { z -1 }
          LINETO(ROUND) { z 1 }
          MOVETO { x 2 }
          LINETO(SQUARE) { z 1 }
        }
        rule DEFAULT { VERTEX { x 1 } VERTEX { y 1 } }
        rule ROUND {
          VERTEX { x 1 } VERTEX { y 1 } VERTEX { x -1 } VERTEX { y -1 }
          CLOSE CAP
        }
        rule SQUARE {
          VERTEX { x 1 } VERTEX { y 1 } VERTEX { x -1 } VERTEX { y -1 }
          CLOSE
        }
      `).positions,
    ).toHaveLength((36 + 24) * 4);
  });

  it('[GEO-R023] preserves existing cap and scope errors', () => {
    expect(
      geometryError(`
        startshape START
        linerule DEFAULT
        rule START { MOVETO { z -1 } LINETO(OPEN) { z 1 } }
        rule DEFAULT { VERTEX { x 1 } VERTEX { y 1 } }
        rule OPEN { VERTEX { x 1 } VERTEX { y 1 } VERTEX { x -1 } CAP }
      `),
    ).toBe('GEO-E005');
  });
});
