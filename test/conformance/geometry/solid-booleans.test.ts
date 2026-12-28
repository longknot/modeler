import { expect, it, vi } from 'vitest';
import * as rational from '../../../src/geometry/clipping/rational.js';
import { prepareConvexProfile } from '../../../src/geometry/convex.js';
import { buildIntermediateGeometry } from '../../../src/geometry/index.js';
import { indexGeometry } from '../../../src/geometry/intermediate.js';
import * as contacts from '../../../src/geometry/solids/contacts.js';
import * as diagonals from '../../../src/geometry/solids/diagonals.js';
import * as exact from '../../../src/geometry/solids/exact.js';
import {
  type Result,
  type Solid,
  type SolidOperation,
  combineSolids,
  prepareSolid,
  solidBuffers,
} from '../../../src/geometry/solids/index.js';
import { FaceIndex } from '../../../src/geometry/solids/spatial.js';
import { stream } from './linerule-helpers.js';

function ok<T>(r: Result<T>) {
  if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
  return r.value;
}
function capture(source: string) {
  const r = buildIntermediateGeometry(stream(source));
  if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
  return r.mesh;
}
const from = (s: string) => ok(prepareSolid(capture(s)));
const apply = (op: SolidOperation, a: Solid, b: Solid) => ok(combineSolids(op, a, b));
const box = (x = -2, y = -2, z = 0, w = 4, h = 4, d = 2, color = '.05 .6 .45') => `startshape BOX
rule BOX {
 MATERIAL {basecolor ${color}}
 MOVETO {x ${x} y ${y} z ${z}}
 LINETO(SECTION) {z ${d}}
}
rule SECTION {
 VERTEX {}
 VERTEX {y ${h}}
 VERTEX {x ${w} y ${h}}
 VERTEX {x ${w}}
 CLOSE CAP
}`;
const drill = (r: number, depth: number, weighted = false) => `startshape TOOL
rule TOOL {
 MATERIAL {basecolor 1 .3 .05}
 MOVETO {x .25 y .125 z 2}
 LINETO(RIM) {z -${depth}}
}
rule RIM {
 24*{rz 15 ${weighted ? 'u .01' : ''}} VERTEX {x ${r}}
 CLOSE CAP
}`;
function mesh(vertices: number[][], faces: number[][]) {
  const positions = faces.flat().flatMap((i) => [...(vertices[i] as number[]), 1]);
  const count = positions.length / 4;
  return indexGeometry(
    {
      positions,
      normals: Array(3 * count).fill(0),
      colors: Array(4 * count).fill(1),
      weights: Array(4 * count).fill(0),
      bones: Array(count).fill(0),
      materialTable: [],
      materialIds: [],
      primitives: [],
    },
    Array.from({ length: count }, () => ({ commandIndex: 0 })),
  );
}
const corners = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
const cube = [0, 2].flatMap((z) => corners.map((p) => [...p, z]));
const base = [
  [0, 1, 2],
  [0, 2, 3],
  ...[0, 1, 2, 3].flatMap((i) => {
    const j = (i + 1) % 4;
    return [
      [i, j, j + 4],
      [i, j + 4, i + 4],
    ];
  }),
];
const closed = [...base, [4, 5, 6], [4, 6, 7]];
function roof(high: number[]) {
  const vertices = cube.map(([x, y, z], i) => [x, y, high[i - 4] ?? z] as number[]);
  return ok(
    prepareSolid(
      mesh([...vertices, [0, 0, 2]], [...base, [4, 5, 8], [5, 6, 8], [6, 7, 8], [7, 4, 8]]),
    ),
  );
}
it('[GEO-R098] prepares inward and outward static shells', () => {
  const s = ok(prepareSolid(mesh(cube, closed)));
  expect(s.volume).toEqual([8n, 1n]);
  expect(s.shells).toMatchObject([{ depth: 0, genus: 0 }]);
  const placed = capture(
    box().replace('startshape BOX', 'startshape MAIN\nrule MAIN { BOX {rx 27 ry 31} }'),
  );
  const tilted = ok(prepareSolid(placed));
  const reference = prepareConvexProfile(placed);
  if (!reference.ok) throw Error('Missing reference profile');
  expect(tilted.vertices).toEqual(reference.vertices);
  // Translations at the two ends of the sweep already have binary64 rounding.
  const [n, d] = tilted.volume;
  expect(Number(n) / Number(d)).toBeCloseTo(32, 12);
  const shell = ok(
    prepareSolid(
      mesh(
        [...cube, ...cube.map(([x, y, z]) => [Number(x) / 2, Number(y) / 2, Number(z) / 2 + 0.5])],
        [...closed, ...closed.map((t) => t.map((i) => i + 8))],
      ),
    ),
  );
  expect(shell.volume).toEqual([7n, 1n]);
  expect(shell.shells.map((p) => p.depth)).toEqual([0, 1]);
});
it('[GEO-R099] selects exact nonconvex and nested volumes', () => {
  const fork = from(`startshape F
rule F { MOVETO {z -1} LINETO(U) {z 2} }
rule U {
 VERTEX {} VERTEX {y 6} VERTEX {x 2 y 6} VERTEX {x 2 y 2}
 VERTEX {x 4 y 2} VERTEX {x 4 y 6} VERTEX {x 6 y 6} VERTEX {x 6} CLOSE CAP
}`);
  const bar = from(box(-2, 3, -2, 9, 2, 5));
  const cut = apply('intersect', fork, bar);
  expect(cut.volume).toEqual([16n, 1n]);
  expect(cut.shells).toHaveLength(2);
  expect(apply('union', fork, bar).volume).toEqual([130n, 1n]);
  expect(apply('difference', fork, bar).volume).toEqual([40n, 1n]);
  const a = from(box());
  const b = from(box(-1, -1, 0.5, 2, 2, 1));
  const hollow = apply('difference', a, b);
  expect(hollow.shells.map((p) => p.depth)).toEqual([0, 1]);
  expect(hollow.volume).toEqual([28n, 1n]);
  const empty = apply('intersect', hollow, b);
  expect(empty.volume).toEqual([0n, 1n]);
  expect(ok(solidBuffers(empty)).positions).toHaveLength(0);
  expect(apply('union', empty, b).volume).toEqual(b.volume);
});
it('[GEO-R100] resolves shared patches and keeps the first material', () => {
  const a = from(box());
  const b = from(box(-2, -2, 0, 4, 4, 2, '1 0 0'));
  for (const op of ['intersect', 'union'] as const) {
    const r = apply(op, a, b);
    expect(r.volume).toEqual(a.volume);
    expect(ok(solidBuffers(r)).materials).toEqual(capture(box()).materialTable);
  }
  expect(apply('difference', a, b).faces).toHaveLength(0);
  const c = from(box(2, -1, 0, 2, 2, 2));
  expect(apply('union', a, c).volume).toEqual([40n, 1n]);
  expect(apply('intersect', a, c).faces).toHaveLength(0);
  expect(apply('difference', a, c).volume).toEqual(a.volume);
  const d = from(box(-0.5, -1));
  expect(apply('intersect', a, d).volume).toEqual([15n, 1n]);
});
it('[GEO-R101] separates contact from branching seams', () => {
  const a = from(box());
  for (const z of [0, 2]) {
    const b = from(box(2, 2, z));
    expect(apply('intersect', a, b).faces).toHaveLength(0);
    expect(apply('difference', a, b).volume).toEqual(a.volume);
    expect(combineSolids('union', a, b)).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'GEO-E010' }],
    });
  }
  const flat = roof([2, 2, 2, 2]);
  const pitched = roof([1, 3, 1, 3]);
  expect(apply('union', flat, pitched).volume).toEqual([26n, 3n]);
  expect(apply('intersect', flat, pitched).volume).toEqual([22n, 3n]);
  expect(combineSolids('difference', flat, pitched).ok).toBe(false);
});
it('[GEO-R102] chains a flush counterbore without rounding', () => {
  const a = from(box());
  // The original fan requires Float32 contractions. Varying a weight
  // retains that layout while keeping the cutter geometry identical.
  function counterbore(weighted: boolean) {
    const hole = apply('difference', a, from(drill(0.875, 2, weighted)));
    const stepped = apply('difference', hole, from(drill(1.125, 1.25, weighted)));
    expect(stepped.shells).toMatchObject([{ genus: 1 }]);
    const [n, d] = stepped.volume;
    expect(Number(n) / Number(d)).toBeCloseTo(
      32 - 12 * Math.sin(Math.PI / 12) * (0.875 ** 2 * 0.75 + 1.125 ** 2 * 1.25),
      9,
    );
    const out = ok(solidBuffers(stepped));
    expect(out.materials).toHaveLength(3);
    expect(out.positions.length).toBeGreaterThan(0);
    if (weighted) {
      expect(out.positions.length / 12).toBeLessThan(stepped.faces.length);
    } else {
      expect(out.positions.length / 12).toBe(stepped.faces.length);
    }
    expect(ok(solidBuffers(stepped))).toEqual(out);
    return stepped.volume;
  }
  expect(counterbore(true)).toEqual(counterbore(false));
});
it('[GEO-R103] expands source attributes and reversed walls', () => {
  const a = capture(box());
  const b = from(box(-1, -1, 1, 2, 2, 2, '1 .3 0'));
  const weights = a.indices.flatMap((i) => [...(a.positions[i] as readonly number[]), 1]);
  const r = apply('difference', ok(prepareSolid({ ...a, weights })), b);
  const out = ok(solidBuffers(r));
  expect(out.materials).toHaveLength(2);
  expect(out.bones.every((x) => x === 0)).toBe(true);
  let wall = false;
  for (let i = 0; i < out.bones.length; i++) {
    const [x, y, z] = out.positions.slice(i * 4, i * 4 + 3);
    if (out.materialIds?.[Math.floor(i / 3)] === 0)
      expect(out.weights.slice(i * 4, i * 4 + 4)).toEqual(out.positions.slice(i * 4, i * 4 + 4));
    else if (
      x === 1 &&
      Math.abs(Number(y)) <= 1 &&
      Number(z) >= 1 &&
      Number(out.normals[i * 3]) < 0
    )
      wall = true;
  }
  expect(wall).toBe(true);
});
it('[GEO-R103] preserves a smooth corner normal when repairing source winding', () => {
  const t = mesh(cube, closed);
  const normals = t.indices.flatMap(() => [0.36, 0.48, 0.8]);
  const s = ok(prepareSolid({ ...t, normals }));
  // First triangle lies on the bottom and originally points up.
  expect(s.sources[0]?.reversed).toBe(true);
  expect(ok(solidBuffers(s)).normals.slice(0, 3)).toEqual(Float32Array.of(-0.36, -0.48, -0.8));
});
it('[GEO-R138] checks the tangent threshold per reversed corner', () => {
  const t = mesh(cube, closed);
  const normals = t.indices.flatMap(() => [1, 0, 1e-12]);
  normals[8] = 2e-12;
  const s = ok(prepareSolid({ ...t, normals }));
  expect(s.sources[0]?.reversed).toBe(true);
  // The bottom triangle changes corner order from 0,1,2 to 0,2,1.
  const out = ok(solidBuffers(s));
  expect(out.normals.slice(0, 9)).toEqual(Float32Array.of(0, 0, -1, -1, -0, -2e-12, 0, 0, -1));
});
it('[GEO-R138] rejects a normal tangent only after rounding', () => {
  // The top face has a small positive X component that disappears in Float32.
  const top = corners.map((p) => [...p, 2 - Number(p[0]) * 1e-8]);
  const t = mesh([...cube.slice(0, 4), ...top], closed);
  const normals = t.indices.flatMap(() => [1, 0, 0]);
  const out = ok(solidBuffers(ok(prepareSolid({ ...t, normals }))));
  expect(out.normals.slice(-9)).toEqual(Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1));
});
it('[GEO-R104] checks rounded contractions and rejects lost topology', () => {
  const split = mesh(
    [...cube, [-1 + 2 ** -30, -1, 0]],
    closed.flatMap((t) =>
      t.includes(0) && t.includes(1)
        ? [
            [0, 8, ...t.filter((i) => i !== 0 && i !== 1)],
            [8, 1, ...t.filter((i) => i !== 0 && i !== 1)],
          ]
        : [t],
    ),
  );
  const s = ok(prepareSolid(split));
  expect(s.faces).toHaveLength(14);
  expect(ok(solidBuffers(s)).positions).toHaveLength(144);
  expect(s.faces).toHaveLength(14);
  const pair = apply('union', from(box()), from(box(2 + 2 ** -30)));
  expect(solidBuffers(pair)).toMatchObject({ ok: false, diagnostics: [{ code: 'GEO-E011' }] });
});
it('[GEO-R105] rejects invalid and oversized inputs without mutation', () => {
  const source = capture(box());
  const before = structuredClone(source);
  for (const m of [
    { ...source, indices: source.indices.slice(3) },
    { ...source, indices: [-1, ...source.indices.slice(1)] },
    { ...source, indices: Array(4097 * 3).fill(0) },
    { ...source, bones: [1, ...source.bones.slice(1)] },
  ]) {
    expect(prepareSolid(m)).toMatchObject({ ok: false, diagnostics: [{ code: 'GEO-E010' }] });
  }
  expect(prepareSolid(source)).toEqual(prepareSolid(source));
  expect(source).toEqual(before);
});

it('[GEO-R106] certifies volume signs or resolves uncertain shells and totals exactly', () => {
  const sums = vi.spyOn(exact, 'add');
  try {
    for (const exponent of [-400, 400]) {
      sums.mockClear();
      const size = 2 ** exponent;
      const tetra = ok(
        prepareSolid(
          mesh(
            [
              [0, 0, 0],
              [size, 0, 0],
              [0, size, 0],
              [0, 0, size],
            ],
            [
              [0, 1, 2],
              [0, 3, 1],
              [0, 2, 3],
              [1, 3, 2],
            ],
          ),
        ),
      );
      expect(sums).toHaveBeenCalled();
      expect(tetra.volume).toEqual(exponent < 0 ? [1n, 6n << 1200n] : [1n << 1199n, 3n]);
    }
    // Both shell signs are clear in isolation. Their difference is tiny.
    const inset = 2 ** -51;
    const inner = cube.map((v) =>
      v.map((x, i) => (i === 2 ? x * (1 - inset) + inset : x * (1 - inset))),
    );
    sums.mockClear();
    const thin = ok(
      prepareSolid(
        mesh([...cube, ...inner], [...closed, ...closed.map((t) => t.map((i) => i + 8))]),
      ),
    );
    expect(sums).toHaveBeenCalled();
    const calls = sums.mock.calls.length;
    const scale = 1n << 51n;
    expect(thin.volume).toEqual([scale ** 3n - (scale - 1n) ** 3n, 1n << 150n]);
    expect(sums).toHaveBeenCalledTimes(calls);
  } finally {
    sums.mockRestore();
  }
});

it('[GEO-R107] defers and caches exact volume across preparation, cuts and expansion', () => {
  const sums = vi.spyOn(exact, 'add');
  try {
    const far = ok(
      prepareSolid(
        mesh(
          cube.map((v) => v.map((x) => 1e8 + x)),
          closed,
        ),
      ),
    );
    const part = apply('difference', from(box()), from(box(-1, -1, 0, 2, 2, 2)));
    expect(ok(solidBuffers(part)).positions.length).toBeGreaterThan(0);
    expect(sums).not.toHaveBeenCalled();
    expect(part.volume).toEqual([24n, 1n]);
    expect(sums).toHaveBeenCalled();
    sums.mockClear();
    expect(part.volume).toEqual([24n, 1n]);
    expect(sums).not.toHaveBeenCalled();
    expect(far.volume).toEqual([8n, 1n]);
    expect(sums).toHaveBeenCalled();
  } finally {
    sums.mockRestore();
  }
});

it('[GEO-R108] reduces raw terms and shortcuts only certified pairs', () => {
  expect(exact.add([0n, 5n], [2n, 6n])).toEqual([1n, 3n]);
  expect(exact.add([2n, 6n], [1n, 5n])).toEqual([8n, 15n]);
  expect(exact.add([2n, 6n], [-1n, 3n])).toEqual([0n, 1n]);
  expect(exact.add([2n, 6n], [2n, 6n])).toEqual([2n, 3n]);
  expect(exact.add([-1n, 7n], [1n, 7n], 'reduced')).toEqual([0n, 1n]);
  const gcd = vi.spyOn(rational, 'gcd');
  try {
    expect(exact.add([1n, 6n], [1n, 10n], 'reduced')).toEqual([4n, 15n]);
    expect(gcd.mock.calls).toEqual([
      [6n, 10n],
      [8n, 2n],
    ]);
    gcd.mockClear();
    expect(exact.add([1n, 3n], [-2n, 5n], 'reduced')).toEqual([-1n, 15n]);
    expect(gcd).toHaveBeenCalledTimes(1);
    gcd.mockClear();
    expect(exact.add([0n, 1n], [-1n, 5n], 'reduced')).toEqual([-1n, 5n]);
    expect(gcd).not.toHaveBeenCalled();
  } finally {
    gcd.mockRestore();
  }
});

it('[GEO-R108] guards uneven face trees and combines reduced shells', () => {
  const pair = apply('union', from(box()), from(box(4)));
  expect(pair.shells.map((shell) => shell.indices.length)).toEqual([12, 12]);
  const sums = vi.spyOn(exact, 'add');
  try {
    expect(pair.volume).toEqual([64n, 1n]);
    // 12 splits into four triples. Each triple merges a raw leaf
    // with an already reduced pair. Only higher merges are certified.
    const kinds = sums.mock.calls.map(([, , kind]) => kind);
    const six = ['raw', 'raw', 'raw', 'raw', 'reduced'];
    const shell = [...six, ...six, 'reduced'];
    expect(kinds).toEqual([...shell, ...shell, 'reduced']);
  } finally {
    sums.mockRestore();
  }
});

it('[GEO-R109] matches exhaustive Boolean selection and validation', () => {
  function run() {
    const a = from(box());
    const b = from(box(-1, -1, 1, 2, 2, 2, '1 .3 0'));
    const part = apply('difference', a, b);
    const contact = combineSolids('union', a, from(box(2, 2)));
    const gap = apply('union', a, from(box(2 + 2 ** -30)));
    return { part, buffers: solidBuffers(part), contact, unsafe: solidBuffers(gap) };
  }
  const indexed = run();
  expect(indexed.buffers.ok).toBe(true);
  expect(indexed.contact.ok).toBe(false);
  expect(indexed.unsafe.ok).toBe(false);
  const scan = vi.spyOn(FaceIndex.prototype, 'query').mockImplementation(function (
    this: FaceIndex,
    box,
    limit = this.faces.length,
  ) {
    return this.faces.flatMap((f, i) => (i < limit && !exact.separated(f, box) ? [i] : []));
  });
  try {
    expect(run()).toEqual(indexed);
    expect(scan).toHaveBeenCalled();
  } finally {
    scan.mockRestore();
  }
});

it('[GEO-R110] defers crossing reduction until recording canonical endpoints', () => {
  // At x = 0 the horizontal triangle spans y = 0..2. The second
  // triangle spans y = -1..1 there, with opposite z on its two sides.
  const a = exact.triangle([
    [-1n, 0n, 0n, 2n],
    [1n, 0n, 0n, 1n],
    [-1n, 6n, 0n, 2n],
  ]);
  const b = exact.triangle([
    [0n, -1n, -1n, 1n],
    [0n, -1n, 1n, 1n],
    [0n, 3n, 1n, 1n],
  ]);
  const reverse = ([p, q, r]: exact.Points) => exact.triangle([p, r, q]);
  const flipped = reverse(a.t);
  const gcd = vi.spyOn(rational, 'gcd');
  try {
    const cuts = [exact.meet(a, b), exact.meet(b, flipped)];
    expect(gcd).not.toHaveBeenCalled();
    for (const cut of cuts) {
      expect(cut?.every((p) => p[3] > 0n)).toBe(true);
      expect(cut?.map(exact.canonical)).toEqual([
        [0n, 0n, 0n, 1n],
        [0n, 1n, 0n, 1n],
      ]);
    }
  } finally {
    gcd.mockRestore();
  }
  const part = apply('difference', from(box()), from(drill(0.875, 2)));
  expect(part.vertices.map(exact.canonical)).toEqual(part.vertices);
  expect(apply('intersect', part, from(box())).volume).toEqual(part.volume);
});

for (const [op, pose, count] of [
  ['difference', 'x .5', 1236],
  ['difference', 'x .47 y .11 rz 17', 1310],
  ['intersect', 'x .5', 900],
  ['intersect', 'x .47 y .11 rz 17', 1014],
] as const) {
  const operation = op === 'difference' ? 'differences' : 'intersections';
  it(`[GEO-R111] repairs translated and rotated BALL ${operation} (${pose}) [GEO-R112] preserves exact cut vertices and attributes on repaired faces`, () => {
    function ball(placement: string, color: string) {
      const input = capture(`startshape MAIN
rule MAIN { MATERIAL {basecolor ${color}} BALL {${placement}} }`);
      const weights = input.indices.flatMap((i) => [...exact.at(input.positions, i), 1]);
      return ok(prepareSolid({ ...input, weights }));
    }
    const cut = apply(op, ball('', '1 .2 .1'), ball(pose, '.1 .2 1'));
    const triangles = cut.faces.map((t) => [...t]);
    const vertices = cut.vertices.map((p) => [...p]);
    const positions = cut.vertices.map((p) => exact.cartesian(p).map(Math.fround));
    const volume = cut.volume;
    const out = ok(solidBuffers(cut));
    expect(out.positions.length / 12).toBe(count);
    expect(out.materials).toHaveLength(2);
    expect(new Set(out.materialIds).size).toBe(2);
    const emitted = new Set<string>();
    for (let i = 0; i < out.positions.length; i += 4)
      emitted.add(out.positions.subarray(i, i + 3).join());
    expect(emitted).toEqual(new Set(positions.map((v) => v.join())));
    // The test weight field is the position on the original source face.
    expect(out.weights.every((w, i) => Math.abs(w - Number(out.positions[i])) < 2e-7)).toBe(true);
    expect(ok(solidBuffers(cut))).toEqual(out);
    expect(cut.faces).toEqual(triangles);
    expect(cut.volume).toBe(volume);
    expect(cut.vertices).toEqual(vertices);
  }, 30000);
}

it('[GEO-R112] refuses to flip across distinct source triangles', () => {
  // The added point rounds onto the other top face's diagonal. Swapping
  // that diagonal would cross the authored triangle boundary.
  const part = ok(
    prepareSolid(
      mesh(
        [...cube, [0.25, 0.25 + 2 ** -30, 2]],
        [...base, [4, 5, 6], [4, 6, 8], [6, 7, 8], [7, 4, 8]],
      ),
    ),
  );
  expect(solidBuffers(part)).toMatchObject({ ok: false, diagnostics: [{ code: 'GEO-E011' }] });
  expect(part.volume).toEqual([8n, 1n]);
});

it('[GEO-R103] interpolates fractional cuts on integer source corners', () => {
  const slab = capture(box(-1, -1, 0, 2, 2, 2));
  const colors = slab.indices.flatMap((i) => [(exact.at(slab.positions, i)[0] + 1) / 2, 0, 0, 1]);
  const part = apply(
    'difference',
    ok(prepareSolid({ ...slab, colors })),
    from(box(0.5, -2, -1, 3, 4, 4, '1 .3 0')),
  );
  const out = ok(solidBuffers(part));
  let cuts = 0;
  for (let i = 0; i < out.positions.length; i += 4) {
    if (out.materialIds?.[Math.floor(i / 12)] !== 0 || out.positions[i] !== 0.5) continue;
    expect(out.colors[i]).toBe(0.75);
    cuts++;
  }
  expect(cuts).toBeGreaterThan(0);
});

it('[GEO-R113] contracts a chain in non-geometric index order', () => {
  // Vertex 9 is indexed before 8 but only 8 initially shares an edge with 0.
  const part = ok(
    prepareSolid(
      mesh(
        [...cube, [-1 + 2 ** -30, -1, 0], [-1 + 2 ** -29, -1, 0]],
        [
          [0, 2, 3],
          [9, 1, 2],
          [0, 8, 2],
          [8, 9, 2],
          [0, 8, 5],
          [8, 9, 5],
          [9, 1, 5],
          ...closed.slice(3),
        ],
      ),
    ),
  );
  expect(part.faces).toHaveLength(16);
  const out = ok(solidBuffers(part));
  expect(out.positions.length / 12).toBe(12);
  expect(ok(solidBuffers(part))).toEqual(out);
  expect(part.faces).toHaveLength(16);
});

for (const [op, reverse, count] of [
  ['intersect', false, 580],
  ['union', false, 1716],
  ['difference', false, 1148],
  ['difference', true, 1148],
] as const) {
  it(`[GEO-R113] contracts blocked BALL edges for ${op} (reverse=${reverse})`, () => {
    const a = from('startshape MAIN\nrule MAIN { BALL {} }');
    const b = from('startshape MAIN\nrule MAIN { BALL {x 1} }');
    const cut = reverse ? apply(op, b, a) : apply(op, a, b);
    const faces = cut.faces.map((t) => [...t]);
    const out = ok(solidBuffers(cut));
    expect(out.positions.length / 12).toBe(count);
    expect(cut.faces).toEqual(faces);
  }, 30000);
}

it('[GEO-R113] keeps topology and orientation gates', () => {
  const gap = apply('union', from(box()), from(box(2 + 2 ** -30)));
  expect(solidBuffers(gap)).toMatchObject({ ok: false, diagnostics: [{ code: 'GEO-E011' }] });
  const ball = from('startshape MAIN\nrule MAIN { BALL {} }');
  const cut = apply('union', ball, from(box(0, -1, -1, 2, 2, 2)));
  expect(solidBuffers(cut)).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'GEO-E011', message: 'Collapsed or reversed Float32 triangle' }],
  });
}, 30000);

it('[GEO-R116] matches unrefined boundary and cross-operand scans', () => {
  function run() {
    const a = from(box());
    const part = apply('difference', a, from(drill(0.875, 2)));
    const contact = combineSolids('union', a, from(box(2, 2)));
    const gap = apply('union', a, from(box(2 + 2 ** -30)));
    return {
      part,
      volume: part.volume,
      buffers: solidBuffers(part),
      contact,
      unsafe: solidBuffers(gap),
    };
  }
  const pairs = vi.spyOn(FaceIndex.prototype, 'pairs');
  try {
    const filtered = run();
    expect(filtered.buffers.ok).toBe(true);
    expect(filtered.contact.ok).toBe(false);
    expect(filtered.unsafe.ok).toBe(false);
    expect(pairs.mock.calls.some(([, limit]) => limit === undefined)).toBe(true);
    expect(pairs.mock.calls.some(([, limit]) => limit !== undefined)).toBe(true);
    pairs.mockImplementation(function (this: FaceIndex, face, before) {
      return this.query(face, before);
    });
    expect(run()).toEqual(filtered);
  } finally {
    pairs.mockRestore();
  }
});

it('[GEO-R117] preserves exact, rounded and rejected boundaries', () => {
  const ball = (pose: string) => from(`startshape MAIN\nrule MAIN { BALL {${pose}} }`);
  const repaired = apply('intersect', ball(''), ball('x .5'));
  const check = vi.spyOn(contacts, 'sharedContact');
  const retry = vi.spyOn(diagonals, 'repairDiagonals');
  function run() {
    const a = from(box());
    const b = from(box(-1, -1, 1, 2, 2, 2));
    const cut = apply('difference', a, b);
    const gap = apply('union', a, from(box(2 + 2 ** -30)));
    const invalid = prepareSolid(mesh([...cube.slice(0, 7), [0.5, -0.5, 2]], closed));
    return {
      cut,
      volume: cut.volume,
      output: solidBuffers(cut),
      invalid,
      unsafe: solidBuffers(gap),
      repaired: solidBuffers(repaired),
    };
  }
  try {
    const filtered = run();
    expect(filtered.output.ok).toBe(true);
    expect(filtered.invalid).toMatchObject({ ok: false, diagnostics: [{ code: 'GEO-E010' }] });
    expect(filtered.unsafe).toMatchObject({ ok: false, diagnostics: [{ code: 'GEO-E011' }] });
    expect(filtered.repaired.ok).toBe(true);
    expect(retry).toHaveBeenCalledWith(repaired, expect.anything(), expect.anything());
    expect(check.mock.results.some((r) => r.value === true)).toBe(true);
    check.mockReturnValue(false);
    expect(run()).toEqual(filtered);
  } finally {
    check.mockRestore();
    retry.mockRestore();
  }
}, 30000);

it('[GEO-R126] reduces retained Boolean endpoints only once', () => {
  const blank = from(box());
  const tool = from(box(-1, -1, -1, 2, 2, 4));
  const reduction = vi.spyOn(exact, 'canonical');
  try {
    const result = apply('difference', blank, tool);
    expect(result.volume).toEqual([24n, 1n]);
    const reduced = new Set(reduction.mock.results.map((r) => r.value));
    expect(reduced.size).toBeGreaterThan(0);
    for (const [point] of reduction.mock.calls) expect(reduced.has(point)).toBe(false);
  } finally {
    reduction.mockRestore();
  }
});

it('[GEO-R130] reuses factors per source and vertex within one conversion', () => {
  function marked(source: string) {
    const m = capture(source);
    const colors = m.indices.flatMap((id, i) => [
      (exact.at(m.positions, id)[0] + 4) / 8,
      Math.floor(i / 3) / 16,
      0,
      1,
    ]);
    const weights = m.indices.flatMap((id) => [...exact.at(m.positions, id), 1]);
    return ok(prepareSolid({ ...m, colors, weights }));
  }
  const part = apply('difference', marked(box()), marked(box(-1, -1, -1, 2, 2, 4)));
  const pairs = new Map<exact.Points, Set<number>>();
  for (const [i, face] of part.faces.entries()) {
    const t = exact.at(part.sources, i).corners;
    const ids = pairs.get(t) ?? new Set<number>();
    for (const id of face) ids.add(id);
    pairs.set(t, ids);
  }
  const count = [...pairs.values()].reduce((sum, ids) => sum + ids.size, 0);
  expect(count).toBeLessThan(part.faces.length * 3);
  expect(count).toBeGreaterThan(part.vertices.length);
  // Only the factor evaluation requests the exact normal of the original triple.
  const normals = vi.spyOn(exact, 'normal');
  try {
    const first = ok(solidBuffers(part));
    expect(ok(solidBuffers(part))).toEqual(first);
    expect(normals.mock.calls.filter(([t]) => pairs.has(t))).toHaveLength(2 * count);
    expect(first.positions.length).toBe(part.faces.length * 12);
    for (let i = 0; i < first.positions.length; i += 4) {
      const src = exact.at(part.sources, Math.floor(i / 12));
      expect(first.colors[i]).toBe((Number(first.positions[i]) + 4) / 8);
      expect(first.colors[i + 1]).toBe(src.face / 16);
      expect(first.weights.slice(i, i + 4)).toEqual(first.positions.slice(i, i + 4));
    }
  } finally {
    normals.mockRestore();
  }
});

it('[GEO-R130] preserves outside-source errors at shared vertices', () => {
  const part = from(box());
  const outside: exact.Points = [
    exact.exactPoint([100, 0, 0]),
    exact.exactPoint([101, 0, 0]),
    exact.exactPoint([100, 1, 0]),
  ];
  const sources = part.sources.map((src, i) =>
    i === part.sources.length - 1 ? { ...src, corners: outside } : src,
  );
  expect(solidBuffers({ ...part, sources })).toEqual({
    ok: false,
    diagnostics: [{ code: 'GEO-E011', message: 'Outside source triangle' }],
  });
  expect(solidBuffers(part).ok).toBe(true);
});
