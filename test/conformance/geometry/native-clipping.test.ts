import { expect, it } from 'vitest';
import { type Pair, type Region, clipRegions } from '../../../src/geometry/clipping/index.js';
import { stream, evaluateSource, geometry } from './linerule-helpers.js';

function box(x: number, y: number, w: number, h: number): Pair[] {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}
const polygon = (ring: Pair[]): Region => [[ring]];
function sweep(expr: string, rules: string) {
  return `startshape S
rule S { MOVETO {} LINETO(RESULT) {z 1} }
rule RESULT = ${expr}
${rules}`;
}

it('[GEO-R082] keeps one-step gaps, merges a shared edge and rounds rational crossings', () => {
  const square = polygon(box(0, 0, 1, 1));
  const apart = polygon(box(1 + Number.EPSILON, 0, 1, 1));
  expect(clipRegions('union', [square, apart])).toHaveLength(2);
  expect(clipRegions('union', [square, polygon(box(1, 0, 1, 1))])).toEqual(
    polygon(box(0, 0, 2, 1)),
  );
  const third = clipRegions('intersect', [
    square,
    polygon([
      [-1, -1],
      [2, 1],
      [2, 3],
    ]),
  ]);
  expect(third.flat(2)).toContainEqual([0, 1 / 3]);
  // The cut at y=0 bisects two adjacent doubles. Check rounding from
  // both sides of an even significand.
  for (const i of [0, 1]) {
    const low = 1 + i * Number.EPSILON;
    const high = low + Number.EPSILON;
    const sloped = polygon([
      [0, -1],
      [low, -1],
      [high, 1],
      [0, 1],
    ]);
    const upper = polygon(box(-1, 0, 4, 2));
    expect(clipRegions('intersect', [sloped, upper]).flat(2)).toContainEqual([i ? high : low, 0]);
  }
  const d = 2 ** -52;
  const shallow = clipRegions('intersect', [
    polygon([
      [0, 0],
      [2, d],
      [2, 1],
      [0, 1],
    ]),
    polygon([
      [0, d],
      [2, 0],
      [2, 1],
      [0, 1],
    ]),
  ]);
  expect(shallow.flat(2)).toContainEqual([1, d / 2]);
});

it('[GEO-R077] [GEO-R082] separates tangent holes, islands and point-only components', () => {
  const outer = polygon(box(-2, -2, 4, 4));
  const cut = polygon([
    [0, -2],
    [1, 0],
    [0, 1],
    [-1, 0],
  ]);
  expect(clipRegions('difference', [outer, cut])[0]).toHaveLength(2);
  const island = polygon(box(-0.25, -0.25, 0.5, 0.5));
  const nested = clipRegions('union', [clipRegions('difference', [outer, cut]), island]);
  expect(nested.map((p) => p.length).sort()).toEqual([1, 2]);
  const shapes = [box(-1, -1, 1, 1), box(0, 0, 1, 1)].map(polygon);
  expect(clipRegions('union', shapes)).toHaveLength(2);
  // More than 30 operands still have distinct membership.
  const holes = Array.from({ length: 32 }, (_, i) => polygon(box(i * 2 + 1, 1, 1, 1)));
  expect(clipRegions('difference', [polygon(box(0, 0, 66, 3)), ...holes])[0]).toHaveLength(33);
});

it('[GEO-R077] counts each use of the same cached operand independently', () => {
  const shape = 'rule A { VERTEX {y 1} VERTEX {} VERTEX {x 1} VERTEX {x 1 y 1} CLOSE }';
  for (const [op, pieces] of [
    ['union', 1],
    ['intersect', 1],
    ['xor', 0],
    ['difference', 0],
  ] as const) {
    const source = sweep(`${op}(profile(A),profile(A))`, shape);
    expect(stream(source).lineProfiles?.RESULT?.polygonStarts).toHaveLength(pieces);
  }
});

it('[GEO-R077] reproduces the three-circle XOR junction and cap mesh', () => {
  const source = sweep(
    'xor(profile(LEFT),profile(RIGHT),profile(TOP))',
    `
rule LEFT { x -.85 y -.43 48*{rz 7.5} VERTEX {x 1.7} CLOSE CAP }
rule RIGHT { x .85 y -.43 48*{rz 7.5} VERTEX {x 1.7} CLOSE }
rule TOP { y .84 48*{rz 7.5} VERTEX {x 1.7} CLOSE }`,
  );
  const result = stream(source).lineProfiles?.RESULT;
  expect(result?.polygonStarts).toHaveLength(4);
  expect(result?.cap).toBe(true);
  const mesh = geometry(source);
  expect(mesh.positions.length / 12).toBe(608);
  expect(geometry(source)).toEqual(mesh);
});

it('[GEO-R082] reports a collapsed edge after binary64 rounding and an oversized intermediate', () => {
  const triangle = 'rule TRI { VERTEX {x 1} VERTEX {x 2 y 1} VERTEX {x 1 y 1} CLOSE }';
  const low =
    'rule LOW { VERTEX {y -1} VERTEX {x 3 y -1} VERTEX {x 3 y .00000000000000003} VERTEX {y .00000000000000003} CLOSE }';
  const thin = evaluateSource(sweep('intersect(profile(TRI),profile(LOW))', `${triangle}\n${low}`));
  expect(thin.diagnostics[0]).toMatchObject({
    code: 'GEO-E005',
    message: expect.stringMatching(/collapse/i),
  });
  const disk = '4100*{rz .08780487804878049} VERTEX {x 1} CLOSE';
  const big = evaluateSource(
    sweep(
      'intersect(union(profile(DISK),profile(OTHER)),profile(DISK))',
      `rule DISK { ${disk} CAP }\nrule OTHER { x 4 ${disk} }`,
    ),
  );
  expect(big.diagnostics[0]).toMatchObject({
    code: 'GEO-E005',
    message: expect.stringContaining('8192'),
  });
});

it('[GEO-R082] bounds subdivision before materializing a dense grid', () => {
  const result = evaluateSource(
    sweep(
      'union(profile(HORIZ),profile(VERT),profile(COVER))',
      `
rule COVER { VERTEX {x -2 y -2} VERTEX {x 361 y -2} VERTEX {x 361 y 361} VERTEX {x -2 y 361} CLOSE }
rule HORIZ { 177*{y 2} CONTOUR { VERTEX {x -1} VERTEX {x 360} VERTEX {x 360 y 1} VERTEX {x -1 y 1} CLOSE } }
rule VERT { 177*{x 2} CONTOUR { VERTEX {y -1} VERTEX {x 1 y -1} VERTEX {x 1 y 360} VERTEX {y 360} CLOSE } }`,
    ),
  );
  expect(result.diagnostics[0]).toMatchObject({
    code: 'GEO-E005',
    message: expect.stringContaining('250000'),
  });
}, 15000);

// A cell oracle checks filled sides as well as area without a second clipper.
it('[GEO-R077] matches directed unit boundaries for seeded rectangle combinations', () => {
  let seed = 1190;
  const integer = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % n;
  };
  const id = (x: number, y: number, u: number, v: number) => `${x},${y}>${u},${v}`;
  for (let k = 0; k < 64; k++) {
    const boxes = Array.from(
      { length: 3 },
      () => [integer(5), integer(5), 1 + integer(5), 1 + integer(5)] as const,
    );
    const shapes = boxes.map((b) => polygon(box(...b)));
    for (const op of ['intersect', 'union', 'difference', 'xor'] as const) {
      const expected = new Set<string>();
      for (let x = 0; x < 9; x++)
        for (let y = 0; y < 9; y++) {
          const bits = boxes.map(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h);
          const count = bits.filter(Boolean).length;
          if (
            !{
              union: count > 0,
              intersect: count === 3,
              xor: count % 2 === 1,
              difference: bits[0] && count === 1,
            }[op]
          )
            continue;
          const cell = box(x, y, 1, 1);
          for (const [i, p] of cell.entries()) {
            const q = cell[(i + 1) % 4] as Pair;
            if (!expected.delete(id(...q, ...p))) expected.add(id(...p, ...q));
          }
        }
      const result = clipRegions(op, shapes);
      const actual: string[] = [];
      for (const ring of result.flat())
        for (const [i, [x, y]] of ring.entries()) {
          const [u, v] = ring[(i + 1) % ring.length] as Pair;
          if ((x !== u && y !== v) || ![x, y, u, v].every(Number.isInteger))
            throw Error('Non-grid edge');
          const dx = Math.sign(u - x);
          const dy = Math.sign(v - y);
          for (let a = x, b = y; a !== u || b !== v; a += dx, b += dy)
            actual.push(id(a, b, a + dx, b + dy));
        }
      expect(actual.sort()).toEqual([...expected].sort());
      if (op !== 'difference') expect(clipRegions(op, shapes.slice().reverse())).toEqual(result);
    }
  }
});
