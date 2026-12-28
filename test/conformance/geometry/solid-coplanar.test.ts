import { expect, it, vi } from 'vitest';
import { checkGeneralPair, checkPair } from '../../../src/geometry/solids/boundary.js';
import * as contacts from '../../../src/geometry/solids/contacts.js';
import * as exact from '../../../src/geometry/solids/exact.js';

const { at, exactPoint, triangle } = exact;
const xy = (x: number, y: number) => exactPoint([x, y, 0]);
const planes = [
  xy,
  (x: number, y: number) => exactPoint([0, x, y]),
  (x: number, y: number) => exactPoint([y, 2, x]),
  (x: number, y: number) => exactPoint([x, y, 3 * x - 5 * y]),
];

it('[GEO-R118] separates in either winding and order on all projections', () => {
  const covers = vi.spyOn(exact, 'covers');
  try {
    for (const p of planes) {
      // Only the diagonal of the first triangle proves separation.
      const [u, v, w] = [p(0, 0), p(4, 0), p(0, 4)] as const;
      const [r, s, t] = [p(1, 4), p(4, 5), p(5, 6)] as const;
      for (const a of [triangle([u, v, w]), triangle([v, u, w])])
        for (const b of [triangle([r, s, t]), triangle([s, r, t])]) {
          expect(exact.meet(a, b)).toBeNull();
          checkPair(a, b);
          checkPair(b, a);
        }
    }
    expect(covers).not.toHaveBeenCalled();
  } finally {
    covers.mockRestore();
  }
});

it('[GEO-R118] distinguishes exact gaps, touches, overlaps and crossings', () => {
  const a = triangle([xy(0, 0), xy(1, 0), xy(0, 1)]);
  const w = 1n << 500n;
  // All three near-edge positions round to (0.5, 0.5).
  for (const d of [-1n, 0n, 1n]) {
    const b = triangle([[w / 2n + d, w / 2n, 0n, w], xy(1, 1), xy(0.5, 1)]);
    expect(contacts.coplanarSeparated(a, b)).toBe(d > 0n);
    if (d > 0n) checkPair(a, b);
    else expect(() => checkPair(a, b)).toThrow('Coplanar overlap');
  }
  const base = triangle([xy(0, 0), xy(4, 0), xy(2, 4)]);
  for (const b of [
    triangle([xy(1, 0), xy(3, 0), xy(2, -1)]),
    triangle([xy(1, 1), xy(3, 1), xy(2, 2)]),
  ])
    expect(() => checkPair(base, b)).toThrow('Coplanar overlap');
  const crossing = triangle([xy(0, 3), xy(4, 3), xy(2, -1)]);
  expect(() => checkPair(base, crossing)).toThrow('Crossing coplanar faces');
});

it('[GEO-R118] preserves shared and noncoplanar checks', () => {
  const p = xy(0, 0);
  const a = triangle([p, xy(4, 0), xy(0, 4)]);
  const other = triangle([exactPoint([1, 1, -1]), exactPoint([1, 1, 1]), xy(3, 3)]);
  const project = vi.spyOn(contacts, 'coplanarSeparated');
  try {
    expect(() => checkPair(a, other)).toThrow('Surface self-intersection');
    expect(project).not.toHaveBeenCalled();
    const shared = triangle([p, xy(1, 1), xy(1, 2)]);
    expect(() => checkGeneralPair(a, shared)).toThrow('Coplanar overlap');
    expect(project).toHaveReturnedWith(false);
  } finally {
    project.mockRestore();
  }
});

function grid(p: typeof xy) {
  const points = Array.from({ length: 9 }, (_, i) => p(i % 3, Math.floor(i / 3)));
  const faces: exact.Face[] = [];
  for (const [i, u] of points.entries())
    for (let j = 0; j < i; j++)
      for (let k = 0; k < j; k++) {
        const t: exact.Points = [u, at(points, j), at(points, k)];
        if (exact.normal(t).some(Boolean)) faces.push(triangle(t));
      }
  return faces;
}

it('[GEO-R118] matches the original checker on coplanar grids', () => {
  // Build independent grids so even coincident vertices have distinct indices.
  const grids = planes.map((p) => [grid(p), grid(p)] as const);
  function verdicts() {
    const results: (string | null)[] = [];
    for (const [left, right] of grids)
      for (const a of left)
        for (const b of right) {
          if (exact.separated(a, b)) continue;
          try {
            checkGeneralPair(a, b);
            results.push(null);
          } catch (error) {
            if (!(error instanceof Error)) throw error;
            results.push(error.message);
          }
        }
    return results;
  }
  const actual = verdicts();
  expect(actual).toHaveLength(22982);
  const disable = vi.spyOn(contacts, 'coplanarSeparated').mockReturnValue(false);
  try {
    expect(actual).toEqual(verdicts());
  } finally {
    disable.mockRestore();
  }
});
