import { describe, expect, it } from 'vitest';
import { intersectBallRay } from '../../../src/geometry/ball-ray.js';
describe('analytic BALL rays', () => {
  it('[GEO-R026] intersects outside, inside, tangent, surface and non-unit rays with t bounds', () => {
    const ball = { center: [0, 0, 0] as const, radius: 1 };
    expect(intersectBallRay(ball, [0, 0, 3], [0, 0, -1])?.distance).toBeCloseTo(2);
    expect(intersectBallRay(ball, [0, 0, 0], [0, 0, 1])?.distance).toBeCloseTo(1);
    expect(intersectBallRay(ball, [1, 0, 3], [0, 0, -1])?.distance).toBeCloseTo(3);
    expect(intersectBallRay(ball, [0, 0, 3], [0, 0, -2])?.distance).toBeCloseTo(1);
    expect(intersectBallRay(ball, [0, 0, 3], [0, 0, -1], 2, 4)).toBeNull();
    expect(intersectBallRay(ball, [0, 0, 3], [0, 0, -1], 0, 2)).toBeNull();
    expect(intersectBallRay(ball, [0, 0, 1], [0, 0, 1])).toBeNull();
    expect(intersectBallRay(ball, [0, 0, 1], [0, 0, -1])?.distance).toBeCloseTo(2);
    expect(intersectBallRay(ball, [0, 0, 10000], [0, 0, -1])?.distance).toBeCloseTo(9999);
    const inside = intersectBallRay(ball, [0, 0, 0], [0, 0, 1]);
    expect(inside?.frontFacing).toBe(false);
    expect(inside?.geometricNormal).toEqual([0, 0, 1]);
    expect(inside?.normal.map((v) => (v === 0 ? 0 : v))).toEqual([0, 0, -1]);
    for (const direction of [
      [0, 0, 0],
      [Number.NaN, 0, 1],
    ] as const)
      expect(intersectBallRay(ball, [0, 0, 3], direction)).toBeNull();
  });
});
