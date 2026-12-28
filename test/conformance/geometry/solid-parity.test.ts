import { expect, it, vi } from 'vitest';
import * as planar from '../../../src/geometry/clipping/rational.js';
import type { Tuple } from '../../../src/geometry/convex.js';
import {
  type Face,
  type V,
  at,
  cartesian,
  distance,
  dot,
  edges,
  exactPoint,
  inside,
  side,
  triangle,
} from '../../../src/geometry/solids/exact.js';
import { FaceIndex } from '../../../src/geometry/solids/spatial.js';

const p = (x: number, y: number, z: number) => exactPoint([x, y, z]);
const origin = p(0, 0, 0);
const vertex = (v: number) => triangle([p(1, v, v), p(1, v + 0.5, v), p(1, v, v + 0.5)]);
const wall = triangle([p(1, -1, -1), p(1, 2, -1), p(1, -1, 2)]);
const reverse = ({ t: [a, b, c] }: Face) => triangle([b, a, c]);

it('[GEO-R120] projects axial and oblique rays exactly in either winding', () => {
  const turn = vi.spyOn(planar, 'turn');
  try {
    const w = 1n << 500n;
    for (const face of [wall, reverse(wall)]) {
      const index = new FaceIndex([face]);
      // Both origins round onto the plane. Only one hit lies ahead.
      expect(inside([w - 1n, 0n, 0n, w], index)).toBe(true);
      expect(inside([w + 1n, 0n, 0n, w], index)).toBe(false);
    }
    expect(turn).toHaveBeenCalled();
    const target = triangle([p(2, 3, 7), p(2, 6, 7), p(2, 3, 10)]);
    for (const face of [target, reverse(target)]) {
      const index = new FaceIndex([vertex(0), vertex(1), face]);
      const attempts = vi.spyOn(index, 'point');
      expect(inside(origin, index)).toBe(true);
      expect(attempts.mock.calls.map(([, ray]) => ray)).toEqual([
        [1n, 0n, 0n],
        [1n, 1n, 1n],
        [1n, 2n, 4n],
      ]);
    }
  } finally {
    turn.mockRestore();
  }
});

it('[GEO-R120] preserves ray retries, strict hits and exhaustion', () => {
  const edge = triangle([p(2, -1, 0), p(2, 1, 0), p(2, 0, 1)]);
  const extension = triangle([p(1, 0, 0), p(1, 1, 1), p(1, 3, 2)]);
  const parallel = triangle([p(1, 0, 1), p(2, 0, 1), p(2, 1, 0)]);
  for (const [sample, faces, count] of [
    [origin, [wall, edge], 2], // Discard the first hit when the next hits an edge.
    [origin, [parallel], 1],
    [p(0, 2, 2), [extension], 1],
    [p(1, 0, 0), [wall], 1],
  ] as const) {
    const index = new FaceIndex(faces);
    const attempts = vi.spyOn(index, 'point');
    expect(inside(sample, index)).toBe(false);
    expect(attempts).toHaveBeenCalledTimes(count);
  }
  const planes = Array.from({ length: 64 }, (_, k) =>
    triangle([origin, p(1, k, k * k), p(0, 0, 1)]),
  );
  const index = new FaceIndex(planes);
  const attempts = vi.spyOn(index, 'point');
  expect(() => inside(origin, index)).toThrow('Ambiguous solid classification');
  expect(attempts).toHaveBeenCalledTimes(64);
});

// Construct the old positive-weight hit explicitly as an independent 3D oracle.
function reference(sample: Tuple, index: FaceIndex) {
  direction: for (let k = 0n; k < 64n; k++) {
    const ray: V = [1n, k, k * k];
    let odd = false;
    for (const id of index.point(cartesian(sample), ray)) {
      const f = at(index.faces, id);
      const d = distance(f, sample);
      const s = dot(f.n, ray);
      if (!s) {
        if (!d) continue direction;
        continue;
      }
      if (!d || d * s > 0n) continue;
      const scale = s * f.t[0][3];
      const flip = scale < 0n ? -1n : 1n;
      const coord = (i: 0 | 1 | 2) => (sample[i] * scale - d * ray[i]) * flip;
      const hit: Tuple = [coord(0), coord(1), coord(2), sample[3] * scale * flip];
      const turns = edges(f.t).map(([a, b]) => side(f.n, a, b, hit));
      if (turns.some((t) => t < 0n)) continue;
      if (turns.includes(0n)) continue direction;
      odd = !odd;
    }
    return odd;
  }
  throw Error('Ambiguous solid classification');
}

it('[GEO-R120] matches the 3D checker on a sample grid', () => {
  const a = p(-2, -2, -2);
  const b = p(3, -1, -1);
  const c = p(-1, 3, 0);
  const d = p(1, 0, 3);
  const index = new FaceIndex([
    triangle([a, b, c]),
    triangle([a, d, b]),
    triangle([b, d, c]),
    triangle([c, d, a]),
  ]);
  const attempts = vi.spyOn(index, 'point');
  for (let x = -3; x <= 3; x++)
    for (let y = -3; y <= 3; y++)
      for (let z = -3; z <= 3; z++) {
        const sample = p(x, y, z);
        attempts.mockClear();
        const expected = reference(sample, index);
        const rays = attempts.mock.calls.map(([, ray]) => ray);
        attempts.mockClear();
        expect(inside(sample, index)).toBe(expected);
        expect(attempts.mock.calls.map(([, ray]) => ray)).toEqual(rays);
      }
});
