import { expect, it } from 'vitest';
import type { Triangle, Tuple } from '../../../src/geometry/convex.js';
import { fragmentWinding, planEdgeSplits } from '../../../src/geometry/solids/index.js';

const vertices: Tuple[] = [
  [0n, 0n, 0n, 1n],
  [2n, 2n, 2n, 1n],
  [0n, 2n, 0n, 1n],
  [2n, 0n, 0n, 1n],
];
const faces: Triangle[] = [
  [0, 1, 2],
  [1, 0, 3],
];
const mid: Tuple = [1n, 1n, 1n, 1n];

it('[GEO-R095] shares exact edge splits in face traversal order', () => {
  const d = 1n << 60n;
  const near: Tuple = [d + 1n, d + 1n, d + 1n, d];
  const right: Tuple = [1n, 2n, 1n, 1n];
  const left: Tuple = [0n, 1n, 0n, 1n];
  const events = [
    [0, near],
    [0, left],
    [0, right],
    [0, [3n, 3n, 3n, 3n]],
    [0, mid],
  ] as const;
  const plan = planEdgeSplits(vertices, faces, events);
  if (!plan.ok) throw Error(plan.diagnostics[0]?.message);
  expect([...plan.byFace]).toEqual([
    [0, [mid, near, right, left]],
    [1, [near, mid]],
  ]);
  expect(planEdgeSplits(vertices, faces, [...events].reverse())).toEqual(plan);
  expect(planEdgeSplits(vertices, faces, [[1, mid], ...events])).toEqual(plan);
});

it('[GEO-R096] isolates edge IDs and rejects invalid events and meshes', () => {
  const all = [...vertices, ...vertices];
  const duplicate: Triangle = [4, 5, 6];
  const input = [...faces, duplicate];
  const copy = structuredClone([all, input]);
  expect(
    planEdgeSplits(all, input, [
      [2, mid],
      [0, vertices[0] as Tuple],
      [1, [2n, 1n, 1n, 2n]],
    ]),
  ).toEqual({
    ok: true,
    byFace: new Map([[2, [mid]]]),
  });
  expect([all, input]).toEqual(copy);
  expect(planEdgeSplits(all, input, [])).toEqual({ ok: true, byFace: new Map() });
  expect(planEdgeSplits([], [], [])).toEqual({ ok: true, byFace: new Map() });
  for (const result of [
    ...[-1, 0.5, 4, Number.NaN].flatMap((id) => [
      planEdgeSplits(vertices, faces, [
        [0, mid],
        [id, mid],
      ]),
      planEdgeSplits(vertices, [[0, 1, id]], []),
    ]),
    planEdgeSplits([...vertices, [1n, 1n, 1n, 0n]], faces, []),
    planEdgeSplits(vertices, faces, [[0, [1n, 1n, 1n, -1n]]]),
  ]) {
    expect(result).toMatchObject({ ok: false, diagnostics: [{ code: 'GEO-E009' }] });
    expect(result).not.toHaveProperty('byFace');
  }
});

it('[GEO-R097] selects oriented fragments for each solid operation', () => {
  for (const [operation, expected] of [
    ['intersect', [0, 1, 0, 1]],
    ['union', [1, 0, 1, 0]],
    ['difference', [1, 0, 0, -1]],
  ] as const) {
    const choices = ([0, 1] as const).flatMap((source) =>
      [false, true].map((inside) => fragmentWinding(operation, source, inside)),
    );
    expect(choices).toEqual(expected);
  }
});
