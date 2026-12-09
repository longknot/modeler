import { describe, expect, it } from 'vitest';

import { buildGeometry } from '../../../src/geometry/index.js';
import type { CommandStream, Frame, LineProfilePoint } from '../../../src/ir/index.js';
import { geometry, geometryError } from './linerule-helpers.js';

const CAP_SOURCE = `
  startshape START
  linerule PROFILE
  rule START { MOVETO { z -1 } LINETO { z 1 } }
  rule PROFILE {
    VERTEX { x 1 }
    VERTEX { y 1 }
    VERTEX { x -1 }
    VERTEX { y -1 }
    CLOSE
    CAP
  }
`;

describe('line profile caps', () => {
  it('[GEO-R016] caps only the first and last segment of each path', () => {
    const onePath = geometry(CAP_SOURCE);
    expect(onePath.positions).toHaveLength(36 * 4);

    const twoPaths = geometry(`
      startshape START
      linerule PROFILE
      rule START {
        MOVETO { z -1 } LINETO { z 1 }
        MOVETO { x 2 } LINETO { z 1 }
      }
      rule PROFILE {
        VERTEX { x 1 }
        VERTEX { y 1 }
        VERTEX { x -1 }
        VERTEX { y -1 }
        CLOSE
        CAP
      }
    `);
    expect(twoPaths.positions).toHaveLength(72 * 4);
  });

  it('[GEO-R016] rejects CAP without CLOSE and ignores caps for short profiles', () => {
    expect(
      geometryError(`
        startshape START
        linerule PROFILE
        rule START { MOVETO { z -1 } LINETO { z 1 } }
        rule PROFILE { VERTEX { x 1 } VERTEX { y 1 } CAP }
      `),
    ).toBe('GEO-E005');

    expect(
      geometry(`
        startshape START
        linerule PROFILE
        rule START { MOVETO { z -1 } LINETO { z 1 } }
        rule PROFILE { VERTEX { x 1 } VERTEX { x -1 } CLOSE CAP }
      `).positions,
    ).toHaveLength(12 * 4);
  });

  it('[GEO-R017] rejects non-planar capped profiles', () => {
    expect(
      geometryError(`
        startshape START
        linerule PROFILE
        rule START { MOVETO { z -1 } LINETO { z 1 } }
        rule PROFILE {
          VERTEX { x 1 }
          VERTEX { y 1 z 0.1 }
          VERTEX { x -1 }
          VERTEX { y -1 }
          CLOSE
          CAP
        }
      `),
    ).toBe('GEO-E005');
  });

  it('[GEO-R017] rejects self-intersecting capped profiles', () => {
    expect(
      geometryError(`
        startshape START
        linerule PROFILE
        rule START { MOVETO { z -1 } LINETO { z 1 } }
        rule PROFILE {
          VERTEX { x 0 y 0 }
          VERTEX { x 2 y 0 }
          VERTEX { x 0 y 2 }
          VERTEX { x 3 y 2 }
          CLOSE
          CAP
        }
      `),
    ).toBe('GEO-E005');
  });

  it('[GEO-R017] orients caps opposite to the path direction', () => {
    const cappedPath = (fromZ: number, toZ: number) => `
      startshape START
      linerule PROFILE
      rule START { MOVETO { z ${fromZ} } LINETO { z ${toZ} } }
      rule PROFILE {
        VERTEX { x 1 }
        VERTEX { y 1 }
        VERTEX { x -1 }
        VERTEX { y -1 }
        CLOSE
        CAP
      }
    `;

    for (const [fromZ, toZ, startNormal, endNormal] of [
      [-1, 1, -1, 1],
      [1, -1, 1, -1],
    ] as const) {
      const buffers = geometry(cappedPath(fromZ, toZ));
      expect(buffers.positions).toHaveLength(36 * 4);
      for (let vertex = 24; vertex < 30; vertex++) {
        expect(buffers.normals[vertex * 3 + 2]).toBeCloseTo(startNormal);
      }
      for (let vertex = 30; vertex < 36; vertex++) {
        expect(buffers.normals[vertex * 3 + 2]).toBeCloseTo(endNormal);
      }
      for (let triangle = 0; triangle < 4; triangle++) {
        const start = 24 + triangle * 3;
        const a = start * 4;
        const b = a + 4;
        const c = a + 8;
        const ux = (buffers.positions[b] as number) - (buffers.positions[a] as number);
        const uy = (buffers.positions[b + 1] as number) - (buffers.positions[a + 1] as number);
        const vx = (buffers.positions[c] as number) - (buffers.positions[a] as number);
        const vy = (buffers.positions[c + 1] as number) - (buffers.positions[a + 1] as number);
        expect(Math.sign(ux * vy - uy * vx)).toBe(triangle < 2 ? startNormal : endNormal);
      }
    }
  });

  it('[GEO-R018] uses endpoint frames and additive profile attributes on caps', () => {
    const frame = (
      z: number,
      color: readonly [number, number, number, number],
      weight: readonly [number, number, number, number],
      bone: number,
    ): Frame => ({
      position: [0, 0, z],
      orientation: [0, 0, 0, 1],
      scale: 1,
      color,
      weight,
      bone,
    });
    const point = (x: number, y: number): LineProfilePoint => ({
      position: [x, y, 0],
      normal: [0, 0, 1],
      color: [0.2, 0, 0, 0],
      weight: [0.5, 0.1, 0, 0],
    });
    const stream: CommandStream = {
      irVersion: 1,
      commands: [
        {
          kind: 'segment',
          command: 'LINETO',
          path: 0,
          from: frame(-1, [0.3, 0, 0, 0], [0.25, 0.1, 0, 0], 1),
          to: frame(1, [0.6, 0, 0, 0], [0.4, 0.2, 0, 0], 2),
        },
      ],
      lineProfile: {
        points: [point(1, 0), point(0, 1), point(-1, 0), point(0, -1)],
        closed: true,
        cap: true,
      },
    };
    const built = buildGeometry(stream);
    if (!built.ok) throw new Error(`geometry failed: ${built.diagnostics[0]?.code}`);
    const buffers = built.buffers;

    const startCap: number[] = [];
    const endCap: number[] = [];
    for (let vertex = 24; vertex < 36; vertex++) {
      const offset = vertex * 4;
      if (
        Math.abs((buffers.positions[offset] as number) - 1) >= 1e-6 ||
        Math.abs(buffers.positions[offset + 1] as number) >= 1e-6
      ) {
        continue;
      }
      const z = buffers.positions[offset + 2] as number;
      if (Math.abs(z + 1) < 1e-6) startCap.push(vertex);
      if (Math.abs(z - 1) < 1e-6) endCap.push(vertex);
    }
    expect(startCap).toHaveLength(1);
    expect(endCap).toHaveLength(1);

    const start = startCap[0] as number;
    expect(buffers.colors[start * 4]).toBeCloseTo(0.5);
    expect(buffers.weights[start * 4]).toBeCloseTo(0.75);
    expect(buffers.bones[start]).toBe(1);

    const end = endCap[0] as number;
    expect(buffers.colors[end * 4]).toBeCloseTo(0.8);
    expect(buffers.weights[end * 4]).toBeCloseTo(0.9);
    expect(buffers.bones[end]).toBe(2);
  });
});
