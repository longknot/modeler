import { expect, it } from 'vitest';
import type { Tuple } from '../../../src/geometry/convex.js';
import {
  type Box,
  distance,
  dot,
  offset,
  separated,
  triangle,
} from '../../../src/geometry/solids/exact.js';

it('[GEO-R131] scans closed intervals once through the first gap', () => {
  for (const size of [3, 6]) {
    for (const gap of [size - 2, size - 1, size]) {
      for (const reverse of [false, true]) {
        const visits: string[] = [];
        const axes: Record<string, number[]> = {};
        function box(label: string): Box {
          const seen: number[] = [];
          axes[label] = seen;
          const bounds = Array.from({ length: size }, (_, i): readonly [number, number] => {
            if (i === 0) return label === 'a' ? [-1, -0] : [0, 1];
            if (i === gap) return label === 'a' ? [0, 1] : [2, 3];
            return [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
          });
          return {
            get bounds() {
              visits.push(label);
              return new Proxy(bounds, {
                get(target, key) {
                  if (typeof key === 'string' && key !== 'length') seen.push(Number(key));
                  return Reflect.get(target, key);
                },
              });
            },
          };
        }
        const a = box('a');
        const b = box('b');
        expect(reverse ? separated(b, a) : separated(a, b)).toBe(gap < size);
        expect(visits.sort()).toEqual(['a', 'b']);
        const expected = Array.from({ length: Math.min(gap + 1, size) }, (_, i) => i);
        expect(axes).toEqual({ a: expected, b: expected });
      }
    }
  }
});

it('[GEO-R132] skips inactive coordinates and keeps exact plane weights', () => {
  const o: Tuple = [1n, 2n, 3n, 7n];
  const p: Tuple = [1n << 500n, -5n, 13n, 11n];
  const x: Tuple = [2n, 2n, 3n, 7n];
  const y: Tuple = [1n, 3n, 3n, 7n];
  const z: Tuple = [1n, 2n, 4n, 7n];
  const xy: Tuple = [2n, 3n, 3n, 7n];
  const yz: Tuple = [1n, 3n, 4n, 7n];
  for (const [a, b] of [
    [x, y],
    [y, z],
    [z, x],
    [xy, z],
    [xy, yz],
  ] as const) {
    const f = triangle([o, a, b]);
    function guard(t: Tuple) {
      return new Proxy(t, {
        get(target, key) {
          if (f.n[Number(key)] === 0n) throw Error('Read inactive coordinate');
          return Reflect.get(target, key);
        },
      });
    }
    for (const point of [p, o, a]) {
      expect(distance({ ...f, t: [guard(o), a, b] }, guard(point))).toBe(
        dot(f.n, offset(point, o)),
      );
    }
  }
});
