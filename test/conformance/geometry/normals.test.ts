import { describe, expect, it } from 'vitest';

import type { Vec3 } from '../../../src/ir/index.js';
import { stream, build, frame, normal, position, segment } from './helpers.js';

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function triangleNormal(buffers: ReturnType<typeof build>, triangle: number): Vec3 {
  const base = triangle * 3;
  const v0 = position(buffers, base);
  const v1 = position(buffers, base + 1);
  const v2 = position(buffers, base + 2);
  return cross(subtract(v1, v0), subtract(v2, v0));
}

describe('geometry normals and winding', () => {
  it('[GEO-R003] straight +X segments use deterministic +Z normals', () => {
    const buffers = build(
      stream(segment(frame({ position: [0, 0, 0] }), frame({ position: [2, 0, 0] }), 'LINETO')),
    );
    for (let index = 0; index < 6; index++) {
      expect(normal(buffers, index)).toEqual([0, 0, 1]);
    }
    for (let triangle = 0; triangle < 2; triangle++) {
      const geometric = triangleNormal(buffers, triangle);
      expect(geometric[0]).toBeCloseTo(0);
      expect(geometric[1]).toBeCloseTo(0);
      expect(geometric[2]).toBeGreaterThan(0);
    }
  });

  it('[GEO-R003] skewed segments keep winding aligned with stored normals', () => {
    const buffers = build(
      stream(segment(frame({ position: [0, 0, 0] }), frame({ position: [2, 3, 4] }))),
    );
    for (let triangle = 0; triangle < 2; triangle++) {
      const geometric = triangleNormal(buffers, triangle);
      const stored = normal(buffers, triangle * 3);
      const dot = geometric[0] * stored[0] + geometric[1] * stored[1] + geometric[2] * stored[2];
      expect(dot).toBeGreaterThan(0);
    }
  });

  it('[GEO-R003] stored normals are unit length', () => {
    const buffers = build(
      stream(
        segment(frame({ position: [0, 0, 0] }), frame({ position: [2, 3, 4] })),
        segment(frame({ position: [2, 3, 4] }), frame({ position: [-1, 0, 2] }), 'BLENDTO'),
      ),
    );
    for (let index = 0; index < buffers.normals.length; index += 3) {
      const x = buffers.normals[index] ?? 0;
      const y = buffers.normals[index + 1] ?? 0;
      const z = buffers.normals[index + 2] ?? 0;
      expect(Math.hypot(x, y, z)).toBeCloseTo(1);
    }
  });

  it('[GEO-R003] degrades to the local X axis when the side product vanishes', () => {
    const buffers = build(
      stream(segment(frame({ position: [0, 0, 0] }), frame({ position: [0, 0, 2] }))),
    );
    expect(normal(buffers, 0)[0]).toBeCloseTo(1);
    expect(normal(buffers, 0)[1]).toBeCloseTo(0);
    expect(normal(buffers, 0)[2]).toBeCloseTo(0);
  });

  it('[GEO-R003] repeated builds are byte-identical', () => {
    const commands = stream(
      segment(frame({ position: [0, 0, 0] }), frame({ position: [2, 3, 4] }), 'BLENDTO'),
      segment(frame({ position: [2, 3, 4] }), frame({ position: [-1, 0, 2] })),
    );
    const first = build(commands);
    const second = build(commands);
    expect(first.positions).toEqual(second.positions);
    expect(first.normals).toEqual(second.normals);
    expect(first.colors).toEqual(second.colors);
  });
});
