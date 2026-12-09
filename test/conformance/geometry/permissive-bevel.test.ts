import { expect, it } from 'vitest';
import { buildGeometry } from '../../../src/geometry/index.js';
import { validateCommandStream, validateDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { stream, geometry, geometryError } from './linerule-helpers.js';

const square = 'VERTEX {x -1 y -1} VERTEX {x 1 y -1} VERTEX {x 1 y 1} VERTEX {x -1 y 1}';

const source = (flag = '', width = 0.2, depth = 0.1, points = square) =>
  `startshape S\nrule S {MOVETO {} LINETO(P) {z 1}}\nrule P {${points} CLOSE CAP BEVEL {width ${width} depth ${depth} segments 4 ${flag}}}`;

it('[LANG-R029] parses literal boolean opt-in and preserves omitted metadata/strict behavior', () => {
  const s = source('permissive true');
  const ast = parse(s);
  expect(ast.ok).toBe(true);
  if (!ast.ok) return;
  const doc = lowerProgram(ast.ast, s);
  expect(doc.ok).toBe(true);
  if (!doc.ok) return;
  expect(validateDocument(JSON.parse(JSON.stringify(doc.document))).ok).toBe(true);
  expect(stream(s).lineProfiles?.P?.bevel?.permissive).toBe(true);
  expect(stream(source()).lineProfiles?.P?.bevel).not.toHaveProperty('permissive');
  expect(geometry(source()).positions).toEqual(geometry(source('permissive false')).positions);
  for (const value of ['1', 'yes', '$x', 'true permissive false'])
    expect(parse(source(`permissive ${value}`)).ok).toBe(false);
  const bad = JSON.parse(JSON.stringify(stream(s)));
  bad.lineProfiles.P.bevel.permissive = 1;
  expect(validateCommandStream(bad).ok).toBe(false);
  expect(buildGeometry(bad).ok).toBe(false);
});

it('[GEO-R041] accepts folded, colliding, concave and overlapping-depth results only with explicit opt-in', () => {
  for (const [w, d] of [
    [2, 0.1],
    [0.2, 0.7],
  ] as const) {
    expect(geometryError(source('', w, d))).toBe('GEO-E005');
    expect(geometry(source('permissive true', w, d)).positions.length).toBeGreaterThan(0);
  }
  const concave = 'VERTEX {} VERTEX {x 2} VERTEX {x 2 y 2} VERTEX {x 1 y 1} VERTEX {y 2}';
  expect(geometryError(source('', 0.1, 0.1, concave))).toBe('GEO-E005');
  expect(geometry(source('permissive true', 0.1, 0.1, concave)).positions.length).toBeGreaterThan(
    0,
  );
  const compound = `CONTOUR {${square} CLOSE} CONTOUR {VERTEX {x -.9 y .9} VERTEX {x .9 y .9} VERTEX {x .9 y -.9} VERTEX {x -.9 y -.9} CLOSE}`;
  const c = source('permissive true', 0.2, 0.1, compound).replace(' CLOSE CAP', ' CAP');
  expect(geometry(c).positions.length).toBeGreaterThan(0);
  expect(geometryError(c.replace('permissive true', 'permissive false'))).toBe('GEO-E005');
  for (const s of [
    source('permissive true').replace('z 1', 'x 1'),
    source('permissive true').replace('z 1', 'z 1 s .9'),
    source('permissive true').replace('z 1', 'z 0'),
    source('permissive true', 0.2, 0.1, 'VERTEX {} VERTEX {x 1 y 1} VERTEX {y 1} VERTEX {x 1}'),
  ])
    expect(geometryError(s)).toBe('GEO-E005');
});

it('[GEO-R042] transports original cap connectivity without rejecting inverted offsets, with finite deterministic data', () => {
  const s = source('permissive true', 2);
  const input = stream(s);
  const saved = JSON.stringify(input);
  const g = buildGeometry(input);
  expect(g.ok).toBe(true);
  if (!g.ok) return;
  expect(JSON.stringify(input)).toBe(saved);
  for (const data of [g.buffers.positions, g.buffers.normals, g.buffers.colors, g.buffers.weights])
    expect(data.every(Number.isFinite)).toBe(true);
  expect(g.buffers.positions).toEqual(geometry(s).positions);
  expect(g.buffers.positions).toEqual(geometry(s, 1).positions);
  let capTriangles = 0;
  for (let i = 0; i < g.buffers.positions.length; i += 12)
    if ([i + 2, i + 6, i + 10].every((j) => Math.abs(g.buffers.positions[j] ?? 1) < 1e-6))
      capTriangles++;
  expect(capTriangles).toBe(2);
});
