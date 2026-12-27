import type { ProfileOperator } from '../../ir/types.js';
import type { Pair } from './rational.js';

export type Ring = Pair[];
export type Region = Ring[][];
export type Membership = (mask: bigint) => boolean;

export function at<T>(values: readonly T[], i: number): T {
  const x = values[i];
  if (x === undefined) throw Error('Missing clipping element');
  return x;
}

export function membership(op: ProfileOperator, count: number): Membership {
  switch (op) {
    case 'union':
      return (mask) => mask !== 0n;
    case 'difference':
      return (mask) => mask === 1n;
    case 'intersect': {
      const all = (1n << BigInt(count)) - 1n;
      return (mask) => mask === all;
    }
    case 'xor':
      return (mask) => {
        let odd = false;
        for (let bits = mask; bits; bits &= bits - 1n) odd = !odd;
        return odd;
      };
  }
}

export interface Loop<T> {
  vertices: T[];
  probe: T;
  hole: boolean;
}

// The leftmost vertex of a simple ring without straight continuations
// is convex. Its turn determines winding without summing a signed area.
export function isHole<T>(
  path: T[],
  compare: (a: T, b: T) => number,
  turn: (a: T, b: T, c: T) => number,
) {
  const n = path.length;
  if (n < 3) throw Error('Degenerate Boolean contour');
  let first = 0;
  for (let i = 1; i < n; i++) if (compare(at(path, i), at(path, first)) < 0) first = i;
  return turn(at(path, (first + n - 1) % n), at(path, first), at(path, (first + 1) % n)) < 0;
}

export function group<T>(
  loops: Loop<T>[],
  crosses: (a: T, b: T, p: T) => boolean,
  output: (p: T) => Pair,
): Region {
  function contains({ vertices }: Loop<T>, point: T) {
    let inside = false;
    let prev = at(vertices, vertices.length - 1);
    for (const v of vertices) {
      if (crosses(prev, v, point)) inside = !inside;
      prev = v;
    }
    return inside;
  }
  const polygons = loops
    .filter((loop) => !loop.hole)
    .map((shell) => ({ shell, holes: [] as Loop<T>[] }));
  for (const hole of loops) {
    if (!hole.hole) continue;
    let owner: (typeof polygons)[number] | undefined;
    for (const poly of polygons) {
      if (contains(poly.shell, hole.probe) && (!owner || contains(owner.shell, poly.shell.probe)))
        owner = poly;
    }
    if (!owner) throw Error('Missing Boolean exterior');
    owner.holes.push(hole);
  }
  return polygons.map(({ shell, holes }) =>
    [shell, ...holes].map((loop) => loop.vertices.map(output)),
  );
}
