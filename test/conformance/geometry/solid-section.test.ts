import { expect, it } from 'vitest';
import { type Face, exactPoint, meet, triangle } from '../../../src/geometry/solids/exact.js';

const p = (x: number, y: number, z = 0) => exactPoint([x, y, z]);
const flat = triangle([p(0, 0), p(4, 0), p(0, 4)]);
const vertical = triangle([p(0, 0), p(0, 2), p(0, 0, 1)]);

it('[GEO-R124] evaluates each visited plane once per vertex', () => {
  // Each signed plane evaluation reads the target normal once.
  function reads(a: Face, b: Face) {
    let left = 0;
    let right = 0;
    meet(
      {
        ...a,
        get n() {
          left++;
          return a.n;
        },
      },
      {
        ...b,
        get n() {
          right++;
          return b.n;
        },
      },
    );
    return [left, right];
  }
  const far = triangle([p(5, 0), p(6, 0), p(5, 1)]);
  // Overlapping boxes, but x+y=6 misses the horizontal triangle.
  const miss = triangle([p(3, 3, -1), p(4, 2, 1), p(2, 4, 1)]);
  expect(reads(flat, far)).toEqual([0, 0]);
  expect(reads(flat, flat)).toEqual([0, 3]);
  expect(reads(flat, miss)).toEqual([0, 3]);
  expect(reads(miss, flat)).toEqual([3, 3]);
  expect(reads(flat, vertical)).toEqual([3, 3]);
});

it('[GEO-R124] preserves full crossing weights and on-plane references', () => {
  // At x=0 the two strict crossings of this face span y=0..2.
  const a = triangle([p(-0.5, 0), p(1, 0), p(-0.5, 3)]);
  const b = triangle([p(0, -1, -1), p(0, -1, 1), p(0, 3, 1)]);
  for (const f of [a, triangle([a.t[0], a.t[2], a.t[1]])]) {
    expect(meet(f, b)).toEqual([
      [0n, 0n, 0n, 24n],
      [0n, 144n, 0n, 144n],
    ]);
    expect(meet(b, f)).toEqual(meet(f, b));
  }
  // Both intervals coincide. On either endpoint tie, the second section wins.
  const edge = meet(a, vertical);
  expect(edge).toHaveLength(2);
  expect(edge?.[0]).toBe(vertical.t[0]);
  expect(edge?.[1]).toBe(vertical.t[1]);
  expect(meet(vertical, a)).toEqual([
    [0n, 0n, 0n, 6n],
    [0n, 12n, 0n, 6n],
  ]);
  const tangent = triangle([p(0, 1), p(0, 2, 1), p(0, 0, 1)]);
  const point = meet(a, tangent);
  expect(point).toHaveLength(1);
  expect(point?.[0]).toBe(tangent.t[0]);
});
