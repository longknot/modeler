import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import * as planar from '../../../src/geometry/clipping/rational.js';
import type { Tuple } from '../../../src/geometry/convex.js';
import { type Points, exactPoint, triangle } from '../../../src/geometry/solids/exact.js';
import { subdivide } from '../../../src/geometry/solids/subdivision.js';

const xy = (x: number, y: number) => exactPoint([x, y, 0]);
function indices(parts: Points[], points: Tuple[]) {
  return parts.map((part) => part.map((p) => points.indexOf(p)));
}

it('[GEO-R119] preserves ordered fragments and reuses projected lines', () => {
  const cross = vi.spyOn(planar, 'cross');
  const side = vi.spyOn(planar, 'lineSide');
  try {
    for (const p of [
      xy,
      (x: number, y: number) => exactPoint([0, x, y]),
      (x: number, y: number) => exactPoint([y, 2, x]),
      (x: number, y: number) => exactPoint([x, y, 3 * x - 5 * y]),
    ]) {
      const [a, b, c, h, r] = [p(0, 0), p(6, 0), p(0, 6), p(1, 1), p(3, 0)] as const;
      for (const reverse of [false, true]) {
        cross.mockClear();
        side.mockClear();
        const face = triangle(reverse ? [a, c, b] : [a, b, c]);
        const parts = subdivide(face, [[h, r]], [r]);
        // Original 3D subdivision order, including tuple identity.
        expect(indices(parts, [a, b, c, h, r])).toEqual(
          reverse
            ? [
                [0, 2, 3],
                [0, 3, 4],
                [2, 1, 3],
                [1, 4, 3],
              ]
            : [
                [0, 4, 3],
                [0, 3, 2],
                [1, 2, 3],
                [1, 3, 4],
              ],
        );
        const lines = cross.mock.calls.map((pair) =>
          pair.map((p) => [p.x, p.y, p.w].join()).join('/'),
        );
        expect(lines.length).toBeGreaterThan(0);
        expect(new Set(lines).size).toBe(lines.length);
        expect(side.mock.calls.length).toBeGreaterThan(lines.length);
      }
    }
  } finally {
    cross.mockRestore();
    side.mockRestore();
  }
});

it('[GEO-R119] splits equal-prefix and sub-ulp points exactly', () => {
  const w = 1n << 500n;
  const a = exactPoint([0, 2, 0]);
  const b = exactPoint([0, 2, 1]);
  const c = exactPoint([0, 3, 1]);
  const d = exactPoint([0, 2, 0.5]);
  const e: Tuple = [0n, 2n * w, w / 2n + 1n, w];
  const parts = subdivide(triangle([a, b, c]), [[a, b]], [e, d]);
  expect(indices(parts, [a, b, c, d, e])).toEqual([
    [0, 3, 2],
    [1, 2, 4],
    [2, 3, 4],
  ]);
});

it('[GEO-R119] filters disjoint intervals and preserves subdivision errors', () => {
  const a = xy(0, 0);
  const b = xy(30, 0);
  const c = xy(0, 30);
  const face = triangle([a, b, c]);
  // The endpoint ranks interleave. No integer rank is inside both intervals.
  expect(() =>
    subdivide(
      face,
      [
        [xy(1, 1), xy(3, 4)],
        [xy(2, 4), xy(4, 1)],
      ],
      [],
    ),
  ).toThrow('Crossing solid constraints');
  const rim = Array.from({ length: 29 }, (_, i) => xy(i + 1, 0));
  const side = vi.spyOn(planar, 'lineSide');
  try {
    const parts = subdivide(face, [], rim);
    expect(indices(parts, [a, b, c, ...rim])).toEqual([
      [0, 3, 2],
      [1, 2, 31],
      ...rim.slice(1).map((_, i) => [2, i + 3, i + 4]),
    ]);
    expect(side.mock.calls.length).toBeGreaterThan(0);
    // 2,064 with both filters. Omitting segment or point pruning costs 2,877 or 7,315.
    expect(side.mock.calls.length).toBeLessThan(2500);
  } finally {
    side.mockRestore();
  }
  expect(() =>
    subdivide(
      face,
      [],
      Array.from({ length: 126 }, (_, i) => xy((i + 1) / 8, 0)),
    ),
  ).toThrow('Solid face subdivision limit');
});

it('[GEO-R127] preserves exact secondary ties and sub-ulp crossings', () => {
  const d = 1n << 500n;
  // XY, XZ and YZ. The second rank is Y on XY and Z on the other two.
  for (const embed of [
    (x: bigint, y: bigint, w: bigint): Tuple => [x, y, 0n, w],
    (x: bigint, y: bigint, w: bigint): Tuple => [x, 0n, y, w],
    (x: bigint, y: bigint, w: bigint): Tuple => [0n, x, y, w],
  ]) {
    const p = (x: bigint, y: bigint) => embed(x, y, 1n);
    const a = p(0n, 0n);
    const b = p(12n, 0n);
    const c = p(0n, 12n);
    const mid = p(3n, 0n);
    for (const reversed of [false, true]) {
      const face = triangle(reversed ? [a, c, b] : [a, b, c]);
      const parts = subdivide(face, [], [mid]);
      expect(indices(parts, [a, b, c, mid])).toEqual(
        reversed
          ? [
              [0, 2, 3],
              [2, 1, 3],
            ]
          : [
              [0, 3, 2],
              [1, 2, 3],
            ],
      );
      // The first point on the sloping segment rounds to height 2.
      // Its exact height puts it above the horizontal constraint.
      const cuts = [
        [p(2n, 2n), p(8n, 2n)],
        [embed(2n * d - 1n, 2n * d + 1n, d), p(6n, 1n)],
      ];
      expect(() => subdivide(face, cuts, [])).toThrow('Crossing solid constraints');
    }
  }
});

function comb() {
  const face = triangle([xy(0, 0), xy(96, 0), xy(0, 96)]);
  const cuts = Array.from({ length: 24 }, (_, i) => [
    xy(2 * i + 1, 1 + (i % 3)),
    xy(2 * i + 2, 24 + (i % 5)),
  ]);
  return { face, cuts };
}

it('[GEO-R127] [GEO-R128] [GEO-R134] prunes dense cuts without changing ordered fragments', () => {
  const { face, cuts } = comb();
  const side = vi.spyOn(planar, 'lineSide');
  try {
    const parts = subdivide(face, cuts, []);
    const ids = indices(parts, [...face.t, ...cuts.flat()]);
    expect(ids).toHaveLength(97);
    // Ordered original tuple indices captured at 58ed6a3 (22,851 fresh turns).
    expect(createHash('sha256').update(JSON.stringify(ids)).digest('hex')).toBe(
      '047b4a15df0181e49c4207c7d0b9a09302d7d2799fbb1e69e87a0ea7d0bd49a0',
    );
    expect(side.mock.calls.length).toBeGreaterThan(0);
    expect(side.mock.calls.length).toBeLessThan(4500);
  } finally {
    side.mockRestore();
  }
});

it('[GEO-R128] [GEO-R133] tests the newest blocking line first', () => {
  const face = triangle([xy(0, 0), xy(20, 0), xy(0, 20)]);
  const cuts = [
    [xy(1, 2), xy(8, 2)],
    [xy(1, 4), xy(8, 4)],
    [xy(5, 1), xy(5, 6)],
  ];
  const side = vi.spyOn(planar, 'lineSide');
  try {
    expect(() => subdivide(face, cuts, [])).toThrow('Crossing solid constraints');
    const horizontal = { x: 0n, y: 7n, w: -28n };
    const vertical = { x: -5n, y: 0n, w: 25n };
    expect(side.mock.calls.slice(-4)).toEqual([
      [horizontal, { x: 5n, y: 1n, w: 1n }],
      [horizontal, { x: 5n, y: 6n, w: 1n }],
      [vertical, { x: 1n, y: 4n, w: 1n }],
      [vertical, { x: 8n, y: 4n, w: 1n }],
    ]);
  } finally {
    side.mockRestore();
  }
});

it('[GEO-R133] evaluates each unordered triple once per subdivision', () => {
  const a = xy(0, 0);
  const b = xy(6, 0);
  const c = xy(0, 6);
  const r = xy(3, 0);
  const side = vi.spyOn(planar, 'lineSide');
  try {
    for (const reverse of [false, true]) {
      side.mockClear();
      const face = triangle(reverse ? [a, c, b] : [a, b, c]);
      const parts = subdivide(face, [], [r]);
      expect(indices(parts, [a, b, c, r])).toEqual(
        reverse
          ? [
              [0, 2, 3],
              [2, 1, 3],
            ]
          : [
              [0, 3, 2],
              [1, 2, 3],
            ],
      );
      // All four triples are visited. Only the split edge is collinear.
      expect(side).toHaveBeenCalledTimes(4);
      expect(side.mock.results.filter((r) => r.value === 0)).toHaveLength(1);
    }
  } finally {
    side.mockRestore();
  }
});

it('[GEO-R134] keeps point rejection first on a full collinear rim', () => {
  const { face, cuts } = comb();
  subdivide(face, cuts, []);
  const a = xy(0, 0);
  const b = xy(128, 0);
  const c = xy(0, 128);
  const rim = Array.from({ length: 125 }, (_, i) => xy(i + 1, 0));
  const side = vi.spyOn(planar, 'lineSide');
  try {
    const parts = subdivide(triangle([a, b, c]), [], rim);
    expect(indices(parts, [a, b, c, ...rim])).toEqual([
      [0, 3, 2],
      [1, 2, 127],
      ...rim.slice(1).map((_, i) => [2, i + 3, i + 4]),
    ]);
    expect(side.mock.calls.length).toBeGreaterThan(0);
    expect(side.mock.calls.length).toBeLessThanOrEqual(16000);
  } finally {
    side.mockRestore();
  }
});
