import { expect, it } from 'vitest';
import { buildGeometry } from '../../../src/geometry/index.js';
import { validateCommandStream, validateDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { stream, geometry, geometryError } from './linerule-helpers.js';

const shape = 'VERTEX {x -1 y -1} VERTEX {x 1 y -1} VERTEX {x 1 y 1} VERTEX {x -1 y 1}';

const source = (block = 'BEVEL {width .2 segments 4}', sweep = 'LINETO(P) {z 1}', points = shape) =>
  `startshape S\nrule S { MOVETO {} ${sweep} }\nrule P { ${points} CLOSE CAP ${block} }`;

it('[LANG-R028] parses defaults/order, lowers and roundtrips bevel metadata', () => {
  const s = source('BEVEL {segments 3 depth .1 width .2}');
  const ast = parse(s);
  expect(ast.ok).toBe(true);
  if (!ast.ok) return;
  const doc = lowerProgram(ast.ast, s);
  expect(doc.ok).toBe(true);
  if (!doc.ok) return;
  expect(validateDocument(JSON.parse(JSON.stringify(doc.document))).ok).toBe(true);
  expect(stream(s).lineProfiles?.P?.bevel).toEqual({ width: 0.2, depth: 0.1, segments: 3 });
  expect(stream(source('BEVEL {width .2}')).lineProfiles?.P?.bevel).toEqual({
    width: 0.2,
    depth: 0.2,
    segments: 1,
  });
  const ir = JSON.parse(JSON.stringify(stream(s)));
  expect(validateCommandStream(ir).ok).toBe(true);
  ir.lineProfiles.P.bevel.width = -1;
  expect(validateCommandStream(ir).ok).toBe(false);
  for (const body of [
    '',
    'depth .2',
    'width 0',
    'width -.2',
    'width .2 width .3',
    'width .2 segments 0',
    'width .2 segments 33',
    'width .2 segments 1.5',
    'width .2 mystery 2',
    'width $x',
  ])
    expect(parse(source(`BEVEL {${body}}`)).ok, body).toBe(false);
  expect(parse(source('BEVEL')).ok).toBe(false);
  expect(
    geometry(
      source('')
        .replace('rule P {', 'rule BEVEL {}\nrule P {')
        .replace(' CLOSE CAP', ' CLOSE CAP BEVEL {}'),
    ).positions.length,
  ).toBeGreaterThan(0);
});

it('[GEO-R036] offsets square edges by width and rejects unsupported/collapsed geometry and sweeps', () => {
  const g = geometry(source());
  const p = g.positions;
  let area = 0;
  for (let i = 0; i < p.length; i += 12)
    if (
      Math.abs(p[i + 2] ?? 1) < 1e-6 &&
      Math.abs(p[i + 6] ?? 1) < 1e-6 &&
      Math.abs(p[i + 10] ?? 1) < 1e-6
    ) {
      for (const j of [i, i + 4, i + 8])
        expect(Math.max(Math.abs(p[j] ?? 0), Math.abs(p[j + 1] ?? 0))).toBeCloseTo(0.8, 6);
      area +=
        Math.abs(
          ((p[i + 4] ?? 0) - (p[i] ?? 0)) * ((p[i + 9] ?? 0) - (p[i + 1] ?? 0)) -
            ((p[i + 5] ?? 0) - (p[i + 1] ?? 0)) * ((p[i + 8] ?? 0) - (p[i] ?? 0)),
        ) / 2;
    }
  expect(area).toBeCloseTo(2.56, 6);
  for (const s of [
    source('BEVEL {width 2}'),
    source('BEVEL {width .6}'),
    source().replace(' CLOSE CAP', ' CLOSE'),
    source().replace(' CLOSE CAP', ' CAP'),
    source('BEVEL {width .1} BEVEL {width .1}'),
    source(undefined, 'LINETO(P) {z 1} LINETO(P) {z 1}'),
    source(undefined, 'LINETO(P) {x 1}'),
    source(undefined, 'LINETO(P) {z 1 s .9}'),
    source(undefined, 'LINETO(P) {}'),
    source(undefined, undefined, 'VERTEX {} VERTEX {x 1} VERTEX {x .4 y .3} VERTEX {y 1}'),
  ])
    expect(geometryError(s), s).toBe('GEO-E005');
});

it('[GEO-R037] emits deterministic rounded/chamfer bands with finite unit normals and unchanged bounds', () => {
  for (const n of [1, 4]) {
    const s = source(`BEVEL {width .2 depth .1 segments ${n}}`);
    const g = geometry(s);
    expect(g.positions.length / 12).toBe(4 * (2 * n + 1) * 2 + 4);
    expect(g.positions).toEqual(geometry(s).positions);
    expect(g.positions).toEqual(geometry(s, 1).positions);
    for (const a of [g.positions, g.normals]) expect(a.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < g.normals.length; i += 3)
      expect(
        Math.hypot(g.normals[i] ?? 0, g.normals[i + 1] ?? 0, g.normals[i + 2] ?? 0),
      ).toBeCloseTo(1, 5);
    const zs = Array.from(g.positions).filter((_, i) => i % 4 === 2);
    expect(Math.min(...zs)).toBeCloseTo(0);
    expect(Math.max(...zs)).toBeCloseTo(1);
  }
  expect(geometry(source('')).positions.length / 12).toBe(12);
});

it('[GEO-R036] accepts clockwise profiles and independent paths, rejects changing nonunit orientations', () => {
  const clockwise = 'VERTEX {x -1 y -1} VERTEX {x -1 y 1} VERTEX {x 1 y 1} VERTEX {x 1 y -1}';
  expect(geometry(source(undefined, undefined, clockwise)).positions.length).toBe(
    geometry(source()).positions.length,
  );
  expect(
    geometry(source(undefined, 'LINETO(P) {z 1} MOVETO {x 3} LINETO(P) {z 1}')).positions.length,
  ).toBe(geometry(source()).positions.length * 2);
  const bad = JSON.parse(JSON.stringify(stream(source())));
  const segment = bad.commands.find((c: { kind: string }) => c.kind === 'segment');
  segment.from.orientation = [0, 0, 0, 2];
  segment.to.orientation = [0, 0, Math.SQRT2, Math.SQRT2];
  const built = buildGeometry(bad);
  expect(built.ok).toBe(false);
  if (!built.ok) expect(built.diagnostics[0]?.code).toBe('GEO-E005');
});

it('[GEO-R037] matches intermediate rounded rings and preserves authored colors and weights', () => {
  const s = source('BEVEL {width .2 depth .1 segments 4}').replace(
    'rule P {',
    'rule P { R .2 G .3 B .4 u .7',
  );
  const g = geometry(s);
  const plain = geometry(s.replace('BEVEL {width .2 depth .1 segments 4}', ''));
  const theta = Math.PI / 4;
  const x = -1 + 0.2 * (1 - Math.sin(theta));
  const z = 0.1 * (1 - Math.cos(theta));
  let found = false;
  for (let i = 0; i < g.positions.length; i += 4)
    if (
      Math.abs((g.positions[i] ?? 0) - x) < 1e-6 &&
      Math.abs((g.positions[i + 1] ?? 0) - x) < 1e-6 &&
      Math.abs((g.positions[i + 2] ?? 0) - z) < 1e-6
    ) {
      const n = (i / 4) * 3;
      expect(g.normals[n]).toBeCloseTo(-0.5, 5);
      expect(g.normals[n + 1]).toBeCloseTo(-0.5, 5);
      expect(g.normals[n + 2]).toBeCloseTo(-Math.SQRT1_2, 5);
      found = true;
    }
  expect(found).toBe(true);
  for (const key of ['colors', 'weights'] as const) {
    const tuples = (a: Float32Array) =>
      new Set(
        Array.from({ length: a.length / 4 }, (_, i) =>
          Array.from(a.slice(i * 4, i * 4 + 4)).join(','),
        ),
      );
    expect(tuples(g[key])).toEqual(tuples(plain[key]));
  }
});

it('[GEO-R036] offsets rotated convex edges and rejects contour/warp bevel placement', () => {
  const diamond = 'VERTEX {x -1} VERTEX {y -1} VERTEX {x 1} VERTEX {y 1}';
  const p = geometry(source(undefined, undefined, diamond)).positions;
  const cap = Array.from({ length: p.length / 4 }, (_, i) => [
    p[i * 4] ?? 0,
    p[i * 4 + 1] ?? 0,
    p[i * 4 + 2] ?? 0,
  ]).filter((v) => Math.abs(v[2] ?? 0) < 1e-6);
  expect(Math.max(...cap.map((v) => Math.abs(v[0] ?? 0)))).toBeCloseTo(1 - 0.2 * Math.SQRT2, 6);
  expect(geometryError(source('', undefined, `CONTOUR {${shape} CLOSE BEVEL {width .1}}`))).toBe(
    'GEO-E005',
  );
  const warp = `${source('', undefined, 'RAILWARP(A,B) { BEVEL {width .1} }')}\nrule A {VERTEX {} VERTEX {x 1 u 1}}\nrule B {VERTEX {y 1} VERTEX {x 1 y 1 u 1}}`;
  expect(geometryError(warp)).toBe('GEO-E005');
});
