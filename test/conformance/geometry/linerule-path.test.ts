import { describe, expect, it } from 'vitest';

import { buildGeometry } from '../../../src/geometry/index.js';
import type { CommandStream } from '../../../src/ir/index.js';
import { stream } from './linerule-helpers.js';

const PATH_SOURCE = `
  startshape START
  linerule PROFILE
  rule START {
    MOVETO { z -1 }
    LINETO { z 1 }
    LINETO { z 1 }
    MOVETO { }
    LINETO { z 1 }
    NEWLINE { }
    LINETO { z 1 }
    RESET { }
    LINETO { z 1 }
  }
  rule PROFILE {
    VERTEX { x 1 }
    VERTEX { y 1 }
    VERTEX { x -1 }
    VERTEX { y -1 }
  }
`;

describe('line profile paths', () => {
  it('[GEO-R015] assigns monotonic path ids only when linerule is active', () => {
    const profiled = stream(PATH_SOURCE);
    const paths = profiled.commands
      .filter((command) => command.kind === 'segment')
      .map((command) => (command.kind === 'segment' ? command.path : undefined));
    expect(paths).toEqual([1, 1, 2, 3, 4]);

    const plain = stream(`
      startshape START
      rule START { MOVETO { z -1 } LINETO { z 1 } MOVETO { } LINETO { z 1 } }
    `);
    expect(
      plain.commands
        .filter((command) => command.kind === 'segment')
        .every((command) => command.kind !== 'segment' || command.path === undefined),
    ).toBe(true);
  });

  it('[GEO-R015] rejects malformed path sequences', () => {
    const frame = {
      position: [0, 0, 0] as const,
      orientation: [0, 0, 0, 1] as const,
      scale: 1,
      color: [0, 0, 0, 0] as const,
      weight: [0, 0, 0, 0] as const,
    };
    const malformed: CommandStream = {
      irVersion: 1,
      lineProfile: {
        points: [
          {
            position: [1, 0, 0],
            normal: [0, 0, 1],
            color: [0, 0, 0, 0],
            weight: [0, 0, 0, 0],
          },
          {
            position: [0, 1, 0],
            normal: [0, 0, 1],
            color: [0, 0, 0, 0],
            weight: [0, 0, 0, 0],
          },
        ],
        closed: false,
        cap: false,
      },
      commands: [
        { kind: 'segment', from: frame, to: frame, command: 'LINETO', path: 1 },
        { kind: 'segment', from: frame, to: frame, command: 'LINETO', path: 0 },
      ],
    };
    const result = buildGeometry(malformed);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('GEO-E006');
  });
});
