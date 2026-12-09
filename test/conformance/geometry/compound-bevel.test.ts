import { expect, it } from 'vitest';
import { validateMovingContours } from '../../../src/geometry/compound-bevel.js';
import { geometry, geometryError } from './linerule-helpers.js';

const rectangle = (r: number, cw = false, x = 0) => {
  const p = [
    [-r, -r],
    [r, -r],
    [r, r],
    [-r, r],
  ];
  if (cw) p.reverse();
  return `CONTOUR {${p.map(([a, b]) => `VERTEX {x ${(a ?? 0) + x} y ${b}}`).join(' ')} CLOSE}`;
};

const nested = `${rectangle(3)} ${rectangle(1.5, true)} ${rectangle(0.5)}`;

const source = (contours = nested, width = 0.1) =>
  `startshape S\nrule S { MOVETO {} LINETO(P) {z .6} }\nrule P {${contours} CAP BEVEL {width ${width} depth .1 segments 4}}`;

function capArea(p: Float32Array, z: number) {
  let area = 0;
  for (let i = 0; i < p.length; i += 12)
    if ([i + 2, i + 6, i + 10].every((j) => Math.abs((p[j] ?? 0) - z) < 1e-6))
      area +=
        Math.abs(
          ((p[i + 4] ?? 0) - (p[i] ?? 0)) * ((p[i + 9] ?? 0) - (p[i + 1] ?? 0)) -
            ((p[i + 5] ?? 0) - (p[i + 1] ?? 0)) * ((p[i + 8] ?? 0) - (p[i] ?? 0)),
        ) / 2;
  return area;
}

it('[GEO-R038] [GEO-R040] shrinks material exteriors/islands and expands openings with compound caps', () => {
  const g = geometry(source());
  expect(capArea(g.positions, 0)).toBeCloseTo(24.04, 4);
  expect(capArea(g.positions, 0.6)).toBeCloseTo(24.04, 4);
  const normals = { outer: 0, hole: 0, island: 0 };
  for (let i = 0; i < g.positions.length; i += 4) {
    const x = g.positions[i] ?? 0;
    const y = g.positions[i + 1] ?? 0;
    const z = g.positions[i + 2] ?? 0;
    const n = (i / 4) * 3;
    if (z > 0.09999 && z < 0.50001 && Math.abs(g.normals[n + 2] ?? 1) < 1e-5) {
      const radius = Math.max(Math.abs(x), Math.abs(y));
      const radial = x * (g.normals[n] ?? 0) + y * (g.normals[n + 1] ?? 0);
      if (Math.abs(radius - 3) < 1e-5) {
        expect(radial).toBeGreaterThan(0);
        normals.outer++;
      }
      if (Math.abs(radius - 1.5) < 1e-5) {
        expect(radial).toBeLessThan(0);
        normals.hole++;
      }
      if (Math.abs(radius - 0.5) < 1e-5) {
        expect(radial).toBeGreaterThan(0);
        normals.island++;
      }
    }
  }
  // Wall vertices lie at the boundaries of the straight wall, z=.1 and .5.
  for (const count of Object.values(normals)) expect(count).toBeGreaterThan(0);
  expect(g.normals.every(Number.isFinite)).toBe(true);
  expect(g.positions).toEqual(geometry(source()).positions);
  expect(g.positions).toEqual(geometry(source(), 1).positions);
});

it('[GEO-R038] supports concave contours and straight collinear continuation with immutable attributes', () => {
  const outline =
    'CONTOUR {VERTEX {} VERTEX {x 2} VERTEX {x 2 y 2} VERTEX {x 1 y 1} VERTEX {y 2} CLOSE}';
  expect(geometry(source(outline, 0.05)).positions.length).toBeGreaterThan(0);
  const straight =
    'CONTOUR {VERTEX {x -2 y -2} VERTEX {y -2} VERTEX {x 2 y -2} VERTEX {x 2 y 2} VERTEX {x -2 y 2} CLOSE}';
  expect(geometry(source(straight)).positions.length).toBeGreaterThan(0);
  const g = geometry(source().replace('rule P {', 'rule P { R .3 G .2 u .7 '));
  expect(g.colors[0]).toBeCloseTo(0.3);
  expect(g.weights[0]).toBeCloseTo(0.7);
});

it('[GEO-R039] rejects contour collisions, collapses and topology loss rather than repairing', () => {
  for (const c of [nested, `${rectangle(1)} ${rectangle(0.9, true)}`, rectangle(0.05)])
    expect(geometryError(source(c, c === nested ? 0.6 : 0.1))).toBe('GEO-E005');
});

it('[GEO-R039] catches transient crossing and identically collinear trajectories with valid endpoints', () => {
  const square = (x: number, y: number) =>
    [
      [-0.5 + x, -0.5 + y],
      [0.5 + x, -0.5 + y],
      [0.5 + x, 0.5 + y],
      [-0.5 + x, 0.5 + y],
    ] as const;
  const stationary = square(0, 0);
  for (const [a, b] of [
    [square(0, 3), square(0, -3)],
    [square(3, 0), square(-3, 0)],
  ] as const) {
    const start = [stationary, a] as const;
    const end = [stationary, b] as const;
    const before = JSON.stringify(start);
    expect(() => validateMovingContours(start, end)).toThrow();
    expect(JSON.stringify(start)).toBe(before);
  }
  expect(() => validateMovingContours([stationary], [stationary])).not.toThrow();
});
