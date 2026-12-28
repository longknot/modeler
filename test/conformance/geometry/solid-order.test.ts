import { expect, it, vi } from 'vitest';
import * as rational from '../../../src/geometry/clipping/rational.js';
import type { Triangle, Tuple } from '../../../src/geometry/convex.js';
import { canonical, compare } from '../../../src/geometry/solids/exact.js';
import { planEdgeSplits } from '../../../src/geometry/solids/index.js';

it('[GEO-R125] stops at the first unequal homogeneous coordinate', () => {
  const d = 1n << 500n;
  const a: Tuple = [-1n, 2n, -3n, 1n];
  const b: Tuple = [-d, 2n * d, -3n * d, d];
  for (const axis of [0, 1, 2, 3]) {
    const reads = new Set<number>();
    function track(t: Tuple) {
      return new Proxy(t, {
        get(target, key, receiver) {
          if (key === '0' || key === '1' || key === '2') reads.add(Number(key));
          return Reflect.get(target, key, receiver);
        },
      });
    }
    const p: Tuple = [
      b[0] + (axis === 0 ? 1n : 0n),
      b[1] + (axis === 1 ? 1n : 0n),
      b[2] + (axis === 2 ? 1n : 0n),
      d,
    ];
    expect(compare(track(a), track(p))).toBe(axis === 3 ? 0 : -1);
    expect(compare(track(p), track(a))).toBe(axis === 3 ? 0 : 1);
    expect([...reads]).toEqual([0, 1, 2].slice(0, axis + 1));
  }
});

it('[GEO-R126] reuses canonical splits and preserves general validation', () => {
  const vertices: Tuple[] = [
    [0n, 0n, 0n, 1n],
    [3n, 0n, 0n, 1n],
    [0n, 1n, 0n, 1n],
    [0n, -1n, 0n, 1n],
  ];
  const faces: Triangle[] = [
    [0, 1, 2],
    [1, 0, 3],
  ];
  const scaled: Tuple = [7n, 0n, 0n, 7n];
  const a = canonical(scaled);
  const b = canonical([2n, 0n, 0n, 1n]);
  const last = canonical(scaled);
  const gcd = vi.spyOn(rational, 'gcd');
  try {
    const plan = planEdgeSplits(
      vertices,
      faces,
      [
        [0, a],
        [0, b],
        [1, last],
      ],
      'canonical',
    );
    expect(gcd).not.toHaveBeenCalled();
    if (!plan.ok) throw Error(plan.diagnostics[0]?.message);
    expect(plan.byFace.get(0)?.[0]).toBe(last);
    expect(plan.byFace.get(1)?.[1]).toBe(last);
    expect(plan.byFace.get(0)?.[1]).toBe(b);
    expect(plan.byFace.get(1)?.[0]).toBe(b);
    expect(
      planEdgeSplits(vertices, faces, [
        [0, scaled],
        [0, b],
      ]),
    ).toEqual(plan);
  } finally {
    gcd.mockRestore();
  }
  for (const invalid of [
    planEdgeSplits(
      vertices,
      faces,
      [
        [0, a],
        [2, b],
      ],
      'canonical',
    ),
    planEdgeSplits(vertices, [[0, 1, 9]], [], 'canonical'),
    planEdgeSplits([...vertices, [0n, 0n, 0n, 0n]], faces, [], 'canonical'),
  ]) {
    expect(invalid).toMatchObject({ ok: false, diagnostics: [{ code: 'GEO-E009' }] });
    expect(invalid).not.toHaveProperty('byFace');
  }
  // @ts-expect-error Raw tuples cannot opt into the trusted path in TypeScript.
  const malformed = planEdgeSplits(vertices, faces, [[0, [0n, 0n, 0n, -1n]]], 'canonical');
  expect(malformed).toMatchObject({ ok: false, diagnostics: [{ code: 'GEO-E009' }] });
  expect(malformed).not.toHaveProperty('byFace');
});
