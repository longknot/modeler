import { afterEach, expect, it, vi } from 'vitest';
import * as compound from '../../../src/geometry/compound-profile.js';
import { visitContourPairs } from '../../../src/geometry/contour-index.js';
import { buildGeometry } from '../../../src/geometry/index.js';
import { stream, geometryError } from './linerule-helpers.js';

afterEach(() => {
  vi.restoreAllMocks();
});

it('[GEO-R081] reuses normalized caps within each geometry build', () => {
  const input = stream(`startshape S
rule S {
  MOVETO {} 6*{} LINETO(TUBE) {z 1}
  MOVETO {x 4} 3*{} LINETO(REVERSED) {z 1}
  MOVETO {x 8} 4*{} LINETO(CUT) {z 1}
}
rule TUBE { CONTOUR { OUTER } CONTOUR { INNER } CAP }
rule REVERSED { CONTOUR { INNER } CONTOUR { OUTER } CAP }
rule OUTER { 32*{rz 11.25} VERTEX {x 1} CLOSE }
rule INNER { 16*{rz -22.5} VERTEX {x .5} CLOSE }
rule CUT = difference(profile(DISK),profile(INNER))
rule DISK { OUTER CAP }`);
  const prepare = vi.spyOn(compound, 'compoundProfile');
  const generated = vi.spyOn(compound, 'polygonCaps');
  const first = buildGeometry(input);
  if (!first.ok) throw Error(JSON.stringify(first.diagnostics));
  // One initial preparation per authored profile. Only REVERSED needs
  // a second preparation because normalization changed its input order.
  expect(prepare).toHaveBeenCalledTimes(3);
  expect(generated).toHaveBeenCalledTimes(1);
  // 48 edges on each of 13 spans, 48 triangles on each of six caps.
  expect(first.buffers.positions).toHaveLength((13 * 96 + 6 * 48) * 12);
  expect(buildGeometry(input)).toEqual(first);
  expect(prepare).toHaveBeenCalledTimes(6);
  expect(generated).toHaveBeenCalledTimes(2);
});

type Point = readonly [number, number];
type Edge = { a: Point; b: Point };
const edges = (points: Point[]): Edge[] =>
  points.map((a, i) => ({ a, b: points[(i + 1) % points.length] as Point }));

function circle(n: number) {
  return edges(
    Array.from({ length: n }, (_, i) => {
      const t = (2 * Math.PI * i) / n;
      return [Math.cos(t), Math.sin(t)];
    }),
  );
}

// Independent exhaustive oracle for the visitor, including duplicate detection.
function compare(input: Edge[]) {
  const keys: number[] = [];
  const method = visitContourPairs(input, (i, j) => keys.push(i * input.length + j));
  const expected: number[] = [];
  for (const [i, u] of input.entries()) {
    for (let j = i + 1; j < input.length; j++) {
      const v = input[j] as Edge;
      if (
        input.length < 32 ||
        ([0, 1] as const).every(
          (d) =>
            Math.max(u.a[d], u.b[d]) + 1e-10 >= Math.min(v.a[d], v.b[d]) - 1e-10 &&
            Math.max(v.a[d], v.b[d]) + 1e-10 >= Math.min(u.a[d], u.b[d]) - 1e-10,
        )
      )
        expected.push(i * input.length + j);
    }
  }
  expect(keys.sort((a, b) => a - b)).toEqual(expected);
  return method;
}

it('[GEO-R079] matches exhaustive candidates and preserves contour rejection', () => {
  expect(compare(circle(31))).toBe('direct');
  expect(compare(circle(32))).toBe('bandsY');
  let visits = 0;
  visitContourPairs(circle(8192), (i, j) => {
    if (j !== i + 1 && !(i === 0 && j === 8191)) throw Error('unexpected non-adjacent pair');
    visits++;
  });
  expect(visits).toBe(8192);
  // Edge touches on both midlines, short gaps on each side of the
  // tolerance, coincident boxes and repeated visits to the same bands.
  for (const gap of [0, 1e-11, 2e-10, 3e-10]) {
    compare([
      ...circle(32),
      ...edges([
        [-1, 0],
        [0, 0],
        [0, 1],
        [gap, 0],
        [1, 0],
        [0, -1],
      ]),
    ]);
  }
  const main = 'startshape S\nrule S { MOVETO {} LINETO(P) {z 1} }\n';
  const base = 'CONTOUR { 32*{rz 11.25} VERTEX {x 1} CLOSE }';
  for (const body of [
    'VERTEX {x 2} VERTEX {x 4 y 2} VERTEX {x 2 y 2} VERTEX {x 3}',
    'VERTEX {x 2} VERTEX {x 4} VERTEX {x 3} VERTEX {x 2 y 1}',
    'VERTEX {x 2} VERTEX {x 2} VERTEX {x 3} VERTEX {x 2 y 1}',
    'VERTEX {x .5} VERTEX {x 2} VERTEX {x 2 y 1}',
  ])
    expect(geometryError(`${main}rule P { ${base} CONTOUR { ${body} CLOSE } CAP }`)).toBe(
      'GEO-E005',
    );

  const triangle = (x: string) => `${main}rule P { ${base} CONTOUR {
    VERTEX {x ${x}} VERTEX {x 2 y -.2} VERTEX {x 2 y .2} CLOSE } CAP }`;
  expect(geometryError(triangle('1.00000000001'))).toBe('GEO-E005');
  expect(geometryError(triangle('1.0000000003'))).toBeUndefined();
});

function slats(angle: number) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return Array.from({ length: 96 }, (_, i) => {
    const y = -0.8 + i / 60;
    const rotate = (x: number, y: number): Point => [x * c - y * s, x * s + y * c];
    return edges([rotate(-1, y), rotate(1, y), rotate(1, y + 1 / 120), rotate(-1, y + 1 / 120)]);
  }).flat();
}

it('[GEO-R080] adapts to slats and bounds references with sweep', () => {
  // Full-span edges fill all eight bands at 32 edges, nine at 33.
  const diagonal: Edge = { a: [-1, -1], b: [1, 1] };
  expect(compare(Array<Edge>(32).fill(diagonal))).toBe('bandsY');
  expect(compare(Array<Edge>(33).fill(diagonal))).toBe('sweepY');
  expect(compare(slats(0))).toBe('bandsY');
  expect(compare(slats(Math.PI / 2))).toBe('bandsX');
  expect(compare(slats(Math.PI / 4))).toMatch(/^sweep[XY]$/);
});
