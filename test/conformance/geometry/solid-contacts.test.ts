import { expect, it, vi } from 'vitest';
import { checkGeneralPair, checkPair } from '../../../src/geometry/solids/boundary.js';
import { sharedContact } from '../../../src/geometry/solids/contacts.js';
import * as exact from '../../../src/geometry/solids/exact.js';

const { exactPoint, triangle } = exact;
const p = exactPoint([0, 0, 0]);
const x = exactPoint([4, 0, 0]);
const y = exactPoint([0, 4, 0]);
const base = triangle([p, x, y]);
const reverse = ({ t: [a, b, c] }: exact.Face) => triangle([b, a, c]);

it('[GEO-R117] proves edge and vertex contacts in either order', () => {
  const meet = vi.spyOn(exact, 'meet');
  try {
    for (const face of [
      triangle([p, x, exactPoint([1, -1, 0])]),
      triangle([p, x, exactPoint([1, 1, 2 ** -500])]),
      triangle([p, exactPoint([1, 1, 1]), exactPoint([1, 2, 2])]),
      // Only the second plane separates strictly.
      triangle([p, exactPoint([-1, 1, 0]), exactPoint([0, 1, 1])]),
      triangle([p, exactPoint([-1, 2, 0]), exactPoint([-1, 3, 0])]),
    ]) {
      for (const a of [base, reverse(base)])
        for (const b of [face, reverse(face)]) {
          checkPair(a, b);
          checkPair(b, a);
        }
    }
    expect(meet).not.toHaveBeenCalled();
  } finally {
    meet.mockRestore();
  }
});

it('[GEO-R117] defers inconclusive and overlapping pairs to the general check', () => {
  const cases = [
    [triangle([p, x, exactPoint([1, 1, 0])]), 'Coplanar overlap'],
    [triangle([p, exactPoint([1, 1, -1]), exactPoint([1, 1, 1])]), 'Surface self-intersection'],
    [triangle([p, exactPoint([1, 1, 0]), exactPoint([2, 1, 0])]), 'Coplanar overlap'],
    // A coordinate match without shared index identity is not adjacency.
    [
      triangle([exactPoint([0, 0, 0]), exactPoint([-1, 2, 0]), exactPoint([-2, 1, 0])]),
      'Coplanar overlap',
    ],
    [triangle([p, exactPoint([-1, 0, 0]), exactPoint([0, -1, 0])]), null],
    [reverse(base), null],
  ] as const;
  const meet = vi.spyOn(exact, 'meet');
  try {
    for (const [face, error] of cases)
      for (const [a, b] of [
        [base, face],
        [face, base],
      ] as const) {
        expect(sharedContact(a, b)).toBe(false);
        if (error) expect(() => checkPair(a, b)).toThrow(error);
        else checkPair(a, b);
      }
    expect(meet).toHaveBeenCalledTimes(2 * cases.length);
  } finally {
    meet.mockRestore();
  }
});

it('[GEO-R117] matches the general checker around a shared vertex', () => {
  // Tilt a planar fan out of XY and interleave noncoplanar rays.
  const rim = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ].map(([u = 0, v = 0]) => exactPoint([u, v, 2 * u - v]));
  rim.push(exactPoint([0, 0, 1]), exactPoint([0, 0, -1]));
  const faces: exact.Face[] = [];
  for (const [i, a] of rim.entries())
    for (const b of rim.slice(0, i)) {
      if (a.slice(0, 3).every((v, k) => v === -exact.at(b, k))) continue;
      faces.push(triangle([p, a, b]));
    }
  function verdict(fn: typeof checkPair, a: exact.Face, b: exact.Face) {
    try {
      fn(a, b);
      return null;
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      return error.message;
    }
  }
  let rejected = 0;
  let acceptedEarly = 0;
  for (const a of faces)
    for (const b of faces) {
      if (a === b) continue;
      const reference = verdict(checkGeneralPair, a, b);
      if (reference) rejected++;
      if (sharedContact(a, b)) acceptedEarly++;
      expect(verdict(checkPair, a, b)).toBe(reference);
    }
  expect(rejected).toBeGreaterThan(0);
  expect(acceptedEarly).toBeGreaterThan(0);
});
