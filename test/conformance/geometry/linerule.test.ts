import { describe, expect, it } from 'vitest';

import { buildGeometry } from '../../../src/geometry/index.js';
import type { CommandStream, Frame, LineProfilePoint } from '../../../src/ir/index.js';
import { stream, geometry } from './linerule-helpers.js';

const PROFILED = `
  startshape START
  linerule PROFILE
  rule START { MOVETO { z -1 } LINETO { z 1 } }
  rule PROFILE {
    VERTEX { x 1 }
    VERTEX { y 1 }
    VERTEX { x -1 }
    VERTEX { y -1 }
  }
`;

describe('line profile template', () => {
  it('[GEO-R010] evaluates linerule once and preserves fixed quads without it', () => {
    const profiled = stream(PROFILED);
    expect(profiled.lineProfile?.points).toHaveLength(4);

    const plain = stream(`
      startshape START
      rule START { MOVETO { z -1 } LINETO { z 1 } }
    `);
    expect(plain.lineProfile).toBeUndefined();
    expect(
      geometry('startshape START\nrule START { MOVETO { z -1 } LINETO { z 1 } }').positions,
    ).toHaveLength(24);
  });

  it('[GEO-R011] collects only VERTEX emissions in source order', () => {
    const source = `
      startshape START
      linerule PROFILE
      rule START { MOVETO { z -1 } LINETO { z 1 } }
      rule PROFILE {
        LINETO { x 9 }
        VERTEX { x 1 }
        NEWLINE {}
        VERTEX { x 2 }
      }
    `;
    const profiled = stream(source);
    expect(profiled.lineProfile?.points.map((point) => point.position)).toEqual([
      [1, 0, 0],
      [2, 0, 0],
    ]);
  });

  it('[GEO-R012] exposes optional profile output and allows short profiles', () => {
    const short = stream(`
      startshape START
      linerule PROFILE
      rule START { MOVETO { z -1 } LINETO { z 1 } }
      rule PROFILE { VERTEX { x 1 } }
    `);
    expect(short.lineProfile?.points).toHaveLength(1);
    expect(
      geometry(`
      startshape START
      linerule PROFILE
      rule START { MOVETO { z -1 } LINETO { z 1 } }
      rule PROFILE { VERTEX { x 1 } }
    `).positions,
    ).toHaveLength(0);
  });

  it('[GEO-R013] applies CLOSE idempotently and defaults to open', () => {
    const open = stream(PROFILED);
    expect(open.lineProfile?.closed).toBe(false);
    const closed = stream(PROFILED.replace('VERTEX { y -1 }', 'VERTEX { y -1 } CLOSE CLOSE'));
    expect(closed.lineProfile?.closed).toBe(true);
    expect(closed.lineProfile?.points).toHaveLength(4);
  });

  it('[GEO-R014] connects open and closed profile edges', () => {
    expect(geometry(PROFILED).positions).toHaveLength(18 * 4);
    expect(
      geometry(PROFILED.replace('VERTEX { y -1 }', 'VERTEX { y -1 } CLOSE')).positions,
    ).toHaveLength(24 * 4);
  });

  it('[GEO-R003] winds profiled side triangles with their stored normals', () => {
    const frame = (z: number): Frame => ({
      position: [0, 0, z],
      orientation: [0, 0, 0, 1],
      scale: 1,
      color: [0, 0, 0, 1],
      weight: [0, 0, 0, 0],
    });
    const point = (x: number, y: number): LineProfilePoint => ({
      position: [x, y, 0],
      normal: [x, y, 0],
      color: [0, 0, 0, 1],
      weight: [0, 0, 0, 0],
    });
    const stream: CommandStream = {
      irVersion: 1,
      commands: [{ kind: 'segment', command: 'LINETO', from: frame(0), to: frame(1) }],
      lineProfile: {
        points: [point(1, 0), point(0, 1), point(-1, 0), point(0, -1)],
        closed: true,
        cap: false,
      },
    };
    const built = buildGeometry(stream);
    if (!built.ok) throw new Error(`geometry failed: ${built.diagnostics[0]?.code}`);
    const { positions, normals } = built.buffers;
    const position = (offset: number): [number, number, number] => [
      positions[offset] as number,
      positions[offset + 1] as number,
      positions[offset + 2] as number,
    ];
    let checked = 0;
    for (let triangle = 0; triangle < positions.length / 12; triangle++) {
      const base = triangle * 12;
      const a = position(base);
      const b = position(base + 4);
      const c = position(base + 8);
      const u: [number, number, number] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v: [number, number, number] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const geometric: [number, number, number] = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      const normalBase = triangle * 9;
      const stored: [number, number, number] = [
        (normals[normalBase] as number) +
          (normals[normalBase + 3] as number) +
          (normals[normalBase + 6] as number),
        (normals[normalBase + 1] as number) +
          (normals[normalBase + 4] as number) +
          (normals[normalBase + 7] as number),
        (normals[normalBase + 2] as number) +
          (normals[normalBase + 5] as number) +
          (normals[normalBase + 8] as number),
      ];
      expect(
        geometric[0] * stored[0] + geometric[1] * stored[1] + geometric[2] * stored[2],
      ).toBeGreaterThan(0);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  });
});
