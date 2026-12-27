import { expect, it } from 'vitest';
import { type Box, at, exactPoint, triangle } from '../../../src/geometry/solids/exact.js';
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
