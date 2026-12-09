import { expect, it } from 'vitest';
import { edgeCollapseBevel } from '../../../src/geometry/edge-collapse-bevel.js';
import type { GeometryBuffers } from '../../../src/geometry/index.js';
import { frontVertices, planOffsetFront } from '../../../src/geometry/offset-front.js';
import { validateCommandStream, validateDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { stream, geometry, geometryError } from './linerule-helpers.js';

type XY = readonly [number, number];

const triangle: readonly XY[] = [
  [-0.1, 0],
  [0.1, 0],
  [0, 1],
];

const notch: readonly XY[] = [
  [-2, 2],
  [-1, 2],
  [-0.01, 0],
  [0.01, 0],
  [1, 2],
  [2, 2],
  [2, -1],
  [-2, -1],
];

const contour = (p: readonly XY[]) =>
  `CONTOUR {${p.map(([x, y]) => `VERTEX {x ${x} y ${y}}`).join(' ')} CLOSE}`;

const source = (p = triangle, width = 0.1, flags = 'edgecollapse true', segments = 4) =>
  `startshape S\nrule S { MOVETO {} LINETO(P) {z 1} }\nrule P { ${
    p === notch
      ? contour([
          [-4, -3],
          [4, -3],
          [4, 4],
          [-4, 4],
        ])
      : ''
  } ${contour(p)} CAP BEVEL {width ${width} depth .1 segments ${segments} ${flags}} }`;

it('[LANG-R031] preserves optional booleans through parsing/IR and rejects invalid flags or combinations', () => {
  const parsed = parse(source());
  if (!parsed.ok) throw Error('parse');
  const bevel = parsed.ast.statements
    .flatMap((s) => (s.kind === 'rule' ? s.body.items : []))
    .find((s) => s.kind === 'command' && s.name === 'BEVEL');
  expect(bevel?.kind === 'command' ? bevel.bevel : undefined).toMatchInlineSnapshot(`
    {
      "depth": 0.1,
      "edgecollapse": true,
      "segments": 4,
      "width": 0.1,
    }
  `);
  const lowered = lowerProgram(parsed.ast, source());
  if (!lowered.ok) throw Error('lower');
  expect(validateDocument(JSON.parse(JSON.stringify(lowered.document))).ok).toBe(true);
  expect(stream(source()).lineProfiles?.P?.bevel?.edgecollapse).toBe(true);
  expect(
    stream(source(triangle, 0.01, 'edgecollapse false')).lineProfiles?.P?.bevel?.edgecollapse,
  ).toBe(false);
  expect(stream(source(triangle, 0.01, '')).lineProfiles?.P?.bevel).not.toHaveProperty(
    'edgecollapse',
  );
  for (const [flags, code] of [
    ['edgecollapse 1', 'LANG-E014'],
    ['edgecollapse yes', 'LANG-E009'],
    ['edgecollapse true edgecollapse false', 'LANG-E009'],
  ]) {
    const result = parse(source(triangle, 0.01, flags));
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.diagnostics[0]).toMatchObject({
        code,
        span: { line: 3, column: expect.any(Number) },
      });
  }
  const bad = JSON.parse(JSON.stringify(stream(source())));
  bad.lineProfiles.P.bevel.edgecollapse = 'true';
  expect(validateCommandStream(bad).ok).toBe(false);
  for (const flags of ['edgecollapse true permissive true', 'edgecollapse true miterlimit 2'])
    expect(geometryError(source(triangle, 0.01, flags))).toBe('GEO-E005');
  expect(geometry(source(triangle, 0.01, '')).positions).toEqual(
    geometry(source(triangle, 0.01, 'edgecollapse false')).positions,
  );
});

it('[GEO-R045] terminates a triangle exactly at its analytic incenter without resurrection', () => {
  const plan = planOffsetFront(triangle, 0.2);
  const radius = 0.1 / (0.1 + Math.sqrt(1.01));
  expect(plan.events).toHaveLength(1);
  expect(plan.events[0]).toBeCloseTo(radius, 10);
  expect(plan.terminal).toBeCloseTo(radius, 10);
  expect(
    frontVertices(plan.stages[0]?.edges ?? [], radius).every(
      (p) => Math.hypot(p[0], p[1] - radius) < 1e-8,
    ),
  ).toBe(true);
  const profile = stream(source(triangle, 0.2)).lineProfiles?.P;
  if (!profile) throw Error('profile');
  const result = edgeCollapseBevel(profile, 1);
  expect(result.caps.points).toHaveLength(0);
  expect(result.patches.length).toBeGreaterThan(0);
  expect(geometry(source(triangle, 0.2)).positions.length).toBeGreaterThan(0);
});

it('[GEO-R045] rejects nonlocal, simultaneous and sub-EPS contacts and nonpoint termination', () => {
  for (const h of [0.2, 1e-10]) {
    const dumbbell: XY[] = [
      [-3, -1],
      [-1, -1],
      [-1, -h],
      [1, -h],
      [1, -1],
      [3, -1],
      [3, 1],
      [1, 1],
      [1, h],
      [-1, h],
      [-1, 1],
      [-3, 1],
    ];
    expect(() => planOffsetFront(dumbbell, 0.3)).toThrow();
  }
  const h = 0.1 * (1 + Math.SQRT1_2);
  const simultaneous: XY[] = [
    [-2.9, -1],
    [-1, -1],
    [-1, -h],
    [1, -h],
    [1, -1],
    [3, -1],
    [3, 1],
    [1, 1],
    [1, h],
    [-1, h],
    [-1, 1],
    [-3, 1],
    [-3, -0.9],
  ];
  expect(() => planOffsetFront(simultaneous, 0.3)).toThrow();
  expect(() =>
    planOffsetFront(
      [
        [-2, -1],
        [2, -1],
        [2, 1],
        [-2, 1],
      ],
      1.1,
    ),
  ).toThrow();
  const almostSquare: XY[] = [
    [-1, -1 - 2.5e-9],
    [1, -1 - 2.5e-9],
    [1, 1 + 2.5e-9],
    [-1, 1 + 2.5e-9],
  ];
  expect(() => planOffsetFront(almostSquare, 1.1)).toThrow();
  expect(geometryError(source(almostSquare, 1.1))).toBe('GEO-E005');
});

it('[GEO-R046] emits finite unit normals, preserves attributes and inputs and closes changing strips', () => {
  const s = source(notch, 0.1).replace('rule P {', 'rule P { R .3 u .7 ');
  const p = stream(s).lineProfiles?.P;
  if (!p) throw Error('profile');
  const before = JSON.stringify(p);
  const result = edgeCollapseBevel(p, 1);
  expect(JSON.stringify(p)).toBe(before);
  expect(result.caps.contours[1]?.points.length).toBeLessThan(notch.length);
  const g = geometry(s);
  expect(g.positions).toEqual(geometry(s, 1).positions);
  expect(g.positions.every(Number.isFinite)).toBe(true);
  for (let i = 0; i < g.normals.length; i += 3)
    expect(Math.hypot(g.normals[i] ?? 0, g.normals[i + 1] ?? 0, g.normals[i + 2] ?? 0)).toBeCloseTo(
      1,
      5,
    );
  expect(g.colors[0]).toBeCloseTo(0.3);
  expect(g.weights[0]).toBeCloseTo(0.7);
});

function assertClosed(g: GeometryBuffers) {
  const edges = new Map<string, number>();
  const balance = new Map<string, number>();
  let volume = 0;
  const p = g.positions;
  for (let i = 0; i < p.length; i += 12) {
    const points = [0, 4, 8].map(
      (j) => [p[i + j] ?? 0, p[i + j + 1] ?? 0, p[i + j + 2] ?? 0] as const,
    );
    const a = points[0];
    const b = points[1];
    const c = points[2];
    if (!a || !b || !c) throw Error('triangle');
    const cross = [
      (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
      (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    ];
    expect(Math.hypot(...cross)).toBeGreaterThan(1e-14);
    volume +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) +
        a[1] * (b[2] * c[0] - b[0] * c[2]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
    const keys = points.map((p) => p.map((v) => v).join(','));
    for (let j = 0; j < 3; j++) {
      const edge = [keys[j], keys[(j + 1) % 3]].sort().join('|');
      edges.set(edge, (edges.get(edge) ?? 0) + 1);
      balance.set(
        edge,
        (balance.get(edge) ?? 0) + ((keys[j] ?? '') < (keys[(j + 1) % 3] ?? '') ? 1 : -1),
      );
    }
  }
  expect([...edges.values()].filter((n) => n !== 2)).toEqual([]);
  expect([...balance.values()].filter((n) => n !== 0)).toEqual([]);
  expect(volume).toBeGreaterThan(0);
}

it('[GEO-R046] closes critical rings, point tips and rebuilt caps with positive volume', () => {
  for (const n of [1, 4]) {
    assertClosed(geometry(source(triangle, 0.2, 'edgecollapse true', n)));
    assertClosed(geometry(source(notch, 0.04, 'edgecollapse true', n)));
  }
});

it('[GEO-R046] puts critical rings at independently computed rounded/chamfer heights', () => {
  const radius = 0.1 / (0.1 + Math.sqrt(1.01));
  for (const n of [1, 4]) {
    const g = geometry(source(triangle, 0.2, 'edgecollapse true', n));
    const z =
      n === 1 ? 0.1 * (1 - radius / 0.2) : 0.1 * (1 - Math.sqrt(1 - (1 - radius / 0.2) ** 2));
    const zs = Array.from(g.positions).filter((_, i) => i % 4 === 2);
    expect(Math.min(...zs)).toBeCloseTo(z, 7);
    expect(Math.max(...zs)).toBeCloseTo(1 - z, 7);
  }
});

it('[GEO-R045] [GEO-R046] rejects collisions, varying point attributes, resource limits and unsupported sweeps', () => {
  const outer: XY[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const hole: XY[] = [
    [-0.9, 0.9],
    [0.9, 0.9],
    [0.9, -0.9],
    [-0.9, -0.9],
  ];
  const collision = source(outer, 0.1).replace(' CAP', ` ${contour(hole)} CAP`);
  expect(geometryError(collision)).toBe('GEO-E005');
  for (const s of [
    source(triangle, 0.02).replace('VERTEX {x 0.1', 'R .2 VERTEX {x 0.1'),
    source(triangle, 0.02).replace('z 1', 'z .2'),
    source(triangle, 0.02).replace('z 1', 'x 1'),
    source(triangle, 0.02).replace('z 1', 'z 1 s .9'),
    source(triangle, 0.02).replace('z 1', 'z -1'),
    source(triangle, 0.02).replace('CLOSE', ''),
    source(triangle, 0.02).replace(' CAP', ''),
    source(triangle, 0.02).replace('LINETO(P) {z 1}', 'LINETO(P) {z .5} LINETO(P) {z 1}'),
  ])
    expect(geometryError(s)).toBe('GEO-E005');
  const many: XY[] = Array.from({ length: 513 }, (_, i) => [
    Math.cos((i * 2 * Math.PI) / 513),
    Math.sin((i * 2 * Math.PI) / 513),
  ]);
  expect(geometryError(source(many, 0.01))).toBe('GEO-E005');
  const p = stream(source(triangle, 0.02)).lineProfiles?.P;
  if (!p) throw Error('profile');
  expect(() =>
    edgeCollapseBevel(
      {
        ...p,
        contours: Array.from({ length: 684 }, () => ({
          closed: true,
          points: p.contours?.[0]?.points ?? [],
        })),
      },
      1,
    ),
  ).toThrow('resource');
});

function capArea(p: Float32Array, z: number): number {
  let result = 0;
  for (let i = 0; i < p.length; i += 12)
    if ([2, 6, 10].every((j) => Math.abs((p[i + j] ?? 0) - z) < 1e-6)) {
      const ax = p[i] ?? 0;
      const ay = p[i + 1] ?? 0;
      const bx = p[i + 4] ?? 0;
      const by = p[i + 5] ?? 0;
      const cx = p[i + 8] ?? 0;
      const cy = p[i + 9] ?? 0;
      result += Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2;
    }
  return result;
}

function capContains(p: Float32Array, z: number, x: number, y: number): boolean {
  for (let i = 0; i < p.length; i += 12) {
    if (![2, 6, 10].every((j) => Math.abs((p[i + j] ?? 0) - z) < 1e-6)) continue;
    const signs = [0, 4, 8].map((j, k) => {
      const n = ((k + 1) % 3) * 4;
      return (
        ((p[i + n] ?? 0) - (p[i + j] ?? 0)) * (y - (p[i + j + 1] ?? 0)) -
        ((p[i + n + 1] ?? 0) - (p[i + j + 1] ?? 0)) * (x - (p[i + j] ?? 0))
      );
    });
    if (signs.every((s) => s >= -1e-9) || signs.every((s) => s <= 1e-9)) return true;
  }
  return false;
}

it('[GEO-R045] [GEO-R046] rebuilds nested caps when an island terminates, retaining hole boundaries and area', () => {
  const outer: XY[] = [
    [-3, -3],
    [3, -3],
    [3, 3],
    [-3, 3],
  ];
  const hole: XY[] = [
    [-1.5, 1.5],
    [1.5, 1.5],
    [1.5, -1.5],
    [-1.5, -1.5],
  ];
  const s = source(outer, 0.2).replace(' CAP', ` ${contour(hole)} ${contour(triangle)} CAP`);
  const g = geometry(s);
  assertClosed(g);
  expect(capArea(g.positions, 0)).toBeCloseTo(19.8, 4);
  expect(capArea(g.positions, 1)).toBeCloseTo(19.8, 4);
  expect(capContains(g.positions, 0, 0, 0.2)).toBe(false);
  expect(capContains(g.positions, 0, 2, 0)).toBe(true);
});

it('[GEO-R045] [GEO-R046] includes exact critical end caps and complete simultaneous point termination', () => {
  const critical = planOffsetFront(notch, 0.04).events[0];
  if (critical === undefined) throw Error('event');
  assertClosed(geometry(source(notch, critical)));
  const square: XY[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  assertClosed(geometry(source(square, 1.2)));
  expect(
    geometryError(
      source(
        [
          [-2, -1],
          [2, -1],
          [2, 1],
          [-2, 1],
        ],
        1.1,
      ),
    ),
  ).toBe('GEO-E005');
});

it('[GEO-R046] closes or rejects Float32 ambiguity immediately around critical widths', () => {
  const critical = planOffsetFront(notch, 0.04).events[0];
  if (critical === undefined) throw Error('event');
  for (const exponent of [6, 8, 10, 12, 14, 15, 16])
    for (const sign of [-1, 1]) {
      const s = source(notch, critical * (1 + sign * 10 ** -exponent));
      const error = geometryError(s);
      if (error !== undefined) expect(error).toBe('GEO-E005');
      else assertClosed(geometry(s));
    }
});
