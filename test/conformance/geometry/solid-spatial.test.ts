import { expect, it, vi } from 'vitest';
import * as rational from '../../../src/geometry/clipping/rational.js';
import {
  type Box,
  at,
  corners,
  exactPoint,
  indexedFaces,
  triangle,
} from '../../../src/geometry/solids/exact.js';
import { FaceIndex } from '../../../src/geometry/solids/spatial.js';

function flat(x: number, y = 0, z = 0) {
  return triangle([exactPoint([x, y, z]), exactPoint([x, y + 1, z]), exactPoint([x, y, z + 1])]);
}

it('[GEO-R109] matches exhaustive closed-box queries in source order', () => {
  const faces = Array.from({ length: 129 }, (_, i) => flat((i * 37) % 11, i % 3, i % 4));
  const index = new FaceIndex(Object.freeze(faces));
  const all = (box: Box, limit = faces.length) =>
    faces.flatMap(({ bounds }, i) =>
      i < limit &&
      bounds.every(([lo, hi], axis) => {
        const [start, end] = at(box.bounds, axis);
        return lo <= end && hi >= start;
      })
        ? [i]
        : [],
    );
  for (const [i, f] of faces.entries()) {
    expect(index.query(f)).toEqual(all(f));
    expect(index.query(f, i)).toEqual(all(f, i));
  }
  const point = [2, 1, 1] as const;
  const inf = Number.POSITIVE_INFINITY;
  const query = (x: number, y: number, z: number) =>
    all({
      bounds: [
        [2, x],
        [1, y],
        [1, z],
      ],
    });
  expect(index.point(point)).toEqual(query(2, 1, 1));
  expect(index.point(point, [1n, 0n, 0n])).toEqual(query(inf, 1, 1));
  expect(index.point(point, [1n, 2n, 4n])).toEqual(query(inf, inf, inf));
  expect(new FaceIndex([]).query(flat(0))).toEqual([]);
  expect(
    index.query({ bounds: Array(3).fill([Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]) }),
  ).toEqual([...faces.keys()]);
});

it('[GEO-R109] prunes sparse queries and preserves rounded ties', () => {
  let reads = 0;
  const faces = Array.from({ length: 512 }, (_, i) => {
    const f = flat((i * 211) % 512);
    return {
      ...f,
      get bounds() {
        reads++;
        return f.bounds;
      },
    };
  });
  const index = new FaceIndex(faces);
  reads = 0;
  expect(index.query(flat(211))).toEqual([1]);
  expect(reads).toBeLessThan(64);
  const scale = 1n << 60n;
  const near = triangle([
    [scale + 1n, 0n, 0n, scale],
    [scale + 1n, scale, 0n, scale],
    [scale + 1n, 0n, scale, scale],
  ]);
  const far = flat(1e150);
  const mixed = new FaceIndex([...faces, near, flat(1 + 2 ** -30), far]);
  expect(mixed.query(flat(1))).toContain(512);
  expect(mixed.query(flat(1))).not.toContain(513);
  expect(mixed.query(far)).toEqual([514]);
});

it('[GEO-R116] filters all six diagonals and keeps touching faces in order', () => {
  for (const axis of [0, 1, 2])
    for (const sign of [-1, 1]) {
      // Parallel triangles, separated on just one of the nine axes.
      function point(x: number, y: number, z: number) {
        const t = [x, sign * y, z] as const;
        return exactPoint([at(t, axis), at(t, (axis + 1) % 3), at(t, (axis + 2) % 3)]);
      }
      const a = triangle([point(0, 0, 0), point(4, 4, 0), point(0, 0, 4)]);
      const b = triangle([point(1, 0, 0), point(5, 4, 0), point(1, 0, 4)]);
      const touching = triangle([point(4, 4, 0), point(5, 4, 0), point(4, 4, 1)]);
      const index = new FaceIndex([b, a, touching, b, a]);
      expect(index.query(a)).toEqual([0, 1, 2, 3, 4]);
      expect(index.pairs(a)).toEqual([1, 2, 4]);
      expect(index.pairs(a, 4)).toEqual([1, 2]);
      expect(index.pairs(b)).toEqual([0, 2, 3]);
      expect(new FaceIndex([]).pairs(a)).toEqual([]);
    }
});

it('[GEO-R116] rounds projections once and caches by identity per index', () => {
  // x-y is constant on each triangle. Adding 1 to an already rounded
  // coordinate at 2^60 loses the separation between these planes.
  function plane(x: bigint, y: bigint, w = 1n) {
    return triangle([
      [x, y, 0n, w],
      [x + 8n, y + 8n, 0n, w],
      [x, y, w, w],
    ]);
  }
  const big = 1n << 60n;
  const a = plane(big, big);
  const b = plane(big + 1n, big);
  const neighbor = triangle([a.t[0], a.t[1], b.t[2]]);
  let reads = 0;
  const counted = {
    ...a,
    get t() {
      reads++;
      return a.t;
    },
  };
  const calls = vi.spyOn(rational, 'rounded');
  try {
    const index = new FaceIndex([neighbor, b]);
    expect(index.query(counted)).toEqual([0, 1]);
    expect(index.pairs(counted)).toEqual([0]);
    expect(calls).toHaveBeenCalledTimes(6 * 6);
    const first = reads;
    expect(first).toBeGreaterThan(0);
    expect(index.pairs(counted)).toEqual([0]);
    expect(reads).toBe(first);
    expect(calls).toHaveBeenCalledTimes(6 * 6);
    expect(new FaceIndex([b]).pairs(counted)).toEqual([]);
    expect(reads).toBeGreaterThan(first);
    expect(calls).toHaveBeenCalledTimes(2 * 6 * 6);
  } finally {
    calls.mockRestore();
  }
  // Distinct exact projected endpoints can round to the same binary64
  // value at normal, subnormal and overflow magnitudes.
  const huge = 1n << 1023n;
  for (const [x, y, w] of [
    [big, 0n, 1n],
    [0n, 0n, 1n << 1076n],
    [huge, -huge, 1n],
    [-huge, huge, 1n],
  ] as const) {
    expect(new FaceIndex([plane(x, y, w)]).pairs(plane(x + 1n, y, w))).toEqual([0]);
  }
});

it('[GEO-R129] reuses Cartesian coordinates only within one indexed face build', () => {
  const d = 1n << 500n;
  const vertices = [
    [d, 0n, 0n, d],
    [d + 1n, 0n, 0n, d],
    exactPoint([1, 1, 0]),
    exactPoint([1, 0, 1]),
    exactPoint([9, 9, 9]),
  ] as const;
  const faces = [
    [0, 1, 2],
    [1, 0, 3],
    [2, 1, 3],
  ] as const;
  const expected = faces.map((f) => triangle(corners(vertices, f)));
  const convert = vi.spyOn(rational, 'binary64');
  try {
    for (const build of [1, 2]) {
      const actual = indexedFaces(vertices, faces);
      // Cartesian conversion uses one XY pair and one Z pair per used index.
      expect(convert).toHaveBeenCalledTimes(build * 4 * 2);
      expect(actual).toEqual(expected);
      expect(actual[0]?.bounds[0]).toEqual([1, 1]);
      for (const [i, f] of actual.entries())
        for (const [j, p] of f.t.entries()) expect(p).toBe(expected[i]?.t[j]);
    }
  } finally {
    convert.mockRestore();
  }
});

it('[GEO-R129] retains lazy conversion and first face errors', () => {
  const vertices = [exactPoint([0, 0, 0]), exactPoint([1, 0, 0])];
  const convert = vi.spyOn(rational, 'binary64');
  try {
    expect(indexedFaces(vertices, [])).toEqual([]);
    expect(() =>
      indexedFaces(vertices, [
        [0, 1, 0],
        [1, 0, 9],
      ]),
    ).toThrow('Degenerate solid triangle');
    expect(() => indexedFaces(vertices, [[1, 0, 9]])).toThrow('Invalid solid index');
    expect(convert).not.toHaveBeenCalled();
  } finally {
    convert.mockRestore();
  }
});

it('[GEO-R135] skips ineligible subtrees before reading bounds', () => {
  // Reverse the spatial order so the first eligible face is in the right branch.
  const faces = Array.from({ length: 64 }, (_, i) => flat(63 - i));
  const index = new FaceIndex(faces);
  const bounds: Box['bounds'] = [
    [0, 63],
    [0, 1],
    [0, 1],
  ];
  let reads = 0;
  const all = {
    get bounds() {
      reads++;
      return bounds;
    },
  };
  expect(new FaceIndex([]).query(all)).toEqual([]);
  expect(index.query(all, 0)).toEqual([]);
  expect(reads).toBe(0);
  expect(index.query(all, 1)).toEqual([0]);
  // One root-to-leaf path in the median tree and a single eligible face.
  expect(reads).toBe(5);
  expect(index.query(all, 11)).toEqual([...Array(11).keys()]);
  expect(index.query(all)).toEqual([...faces.keys()]);
});
