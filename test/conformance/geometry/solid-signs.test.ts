import { expect, it, vi } from 'vitest';
import * as planar from '../../../src/geometry/clipping/rational.js';
import { boundary, checkGeneralPair, checkPair } from '../../../src/geometry/solids/boundary.js';
import { planeSigns, sharedContact } from '../../../src/geometry/solids/contacts.js';
import * as exact from '../../../src/geometry/solids/exact.js';

const { triangle, exactPoint } = exact;
const p = exactPoint([0, 0, 0]);
const x = exactPoint([4, 0, 0]);
const y = exactPoint([0, 4, 0]);
const base = triangle([p, x, y]);
const reverse = ({ t: [a, b, c] }: exact.Face) => triangle([c, b, a]);

it('[GEO-R121] reuses signs only for the current query face', () => {
  const flat = exactPoint([0, -1, 0]);
  const above = exactPoint([0, 0, 1]);
  const below = exactPoint([0, 0, -1]);
  const distance = vi.spyOn(exact, 'distance');
  try {
    const classify = planeSigns();
    for (const q of [flat, above, below]) {
      const other = triangle([p, x, q]);
      checkPair(base, other, classify);
      checkPair(base, other, classify);
    }
    expect(distance).toHaveBeenCalledTimes(3);
    expect(classify(base, [...flat])).toBe(0);
    expect(classify(reverse(base), above)).toBe(-1);
    expect(classify(base, above)).toBe(1);
    expect(planeSigns()(base, above)).toBe(1);
    expect(distance).toHaveBeenCalledTimes(7);

    // Every earlier face of a tetrahedron contributes the same opposite
    // point for this query face. Six edge pairs need just three signs.
    for (let i = 0; i < 2; i++) {
      distance.mockClear();
      boundary(
        [p, x, y, above],
        [
          [0, 2, 1],
          [0, 1, 3],
          [0, 3, 2],
          [1, 2, 3],
        ],
        [],
      );
      expect(distance).toHaveBeenCalledTimes(3);
    }
  } finally {
    distance.mockRestore();
  }
});

it('[GEO-R122] projects shared contacts with strict exterior signs', () => {
  const line = vi.spyOn(planar, 'lineSide');
  try {
    for (const point of [
      (s: number, t: number) => exactPoint([s, t, 0]),
      (s: number, t: number) => exactPoint([0, s, t]),
      (s: number, t: number) => exactPoint([t, 0, s]),
      (s: number, t: number) => exactPoint([s, t, 2 * s - 3 * t]),
    ]) {
      const u = point(4, 0);
      const a = triangle([p, u, point(0, 4)]);
      for (const [b, early] of [
        [triangle([p, u, point(0, -1)]), true],
        [triangle([p, u, point(1, 1)]), false],
        [triangle([p, point(-2, 1), point(-1, 2)]), true],
        [triangle([p, point(-1, 0), point(0, -1)]), false],
        [triangle([p, point(1, 1), point(1, 2)]), false],
      ] as const) {
        for (const left of [a, reverse(a)])
          for (const right of [b, reverse(b)]) {
            expect(sharedContact(left, right)).toBe(early);
            expect(sharedContact(right, left)).toBe(early);
          }
      }
    }
    expect(line).toHaveBeenCalled();
  } finally {
    line.mockRestore();
  }
});

it('[GEO-R123] distinguishes opposite and overlapping intersection rays', () => {
  const meet = vi.spyOn(exact, 'meet');
  try {
    for (const d of [-1, 1])
      for (const z of [0, -1]) {
        const other = triangle([p, exactPoint([d / 2, d / 2, z]), exactPoint([d / 4, d / 4, 1])]);
        for (const a of [base, reverse(base)])
          for (const b of [other, reverse(other)]) {
            for (const [left, right] of [
              [a, b],
              [b, a],
            ] as const) {
              meet.mockClear();
              if (d < 0) {
                checkPair(left, right);
                expect(meet).not.toHaveBeenCalled();
              } else {
                expect(() => checkPair(left, right)).toThrow('Surface self-intersection');
                expect(meet).toHaveBeenCalledOnce();
              }
            }
          }
      }
  } finally {
    meet.mockRestore();
  }
});

it('[GEO-R123] matches the general check around an incident fan', () => {
  const vertices = [];
  for (const a of [-1, 0, 1])
    for (const b of [-1, 0, 1])
      for (const c of [-1, 0, 1])
        if ((a || b || c) && (!c || !b)) vertices.push(exactPoint([a, b, c]));
  const faces: exact.Face[] = [];
  for (const [i, s] of vertices.entries())
    for (const t of vertices.slice(0, i)) {
      const points: exact.Points = [p, s, t];
      if (exact.normal(points).some(Boolean)) faces.push(triangle(points));
    }
  const classify = planeSigns();
  function outcome(fn: () => void) {
    try {
      fn();
      return null;
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      return e.message;
    }
  }
  let rejected = 0;
  for (const a of faces)
    for (const b of faces) {
      if (a === b) continue;
      const expected = outcome(() => checkGeneralPair(a, b));
      if (expected) rejected++;
      expect(outcome(() => checkPair(a, b, classify))).toBe(expected);
    }
  expect(faces).toHaveLength(84);
  expect(rejected).toBe(1068);
});
