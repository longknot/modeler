import { expect, it } from 'vitest';
import { compoundBevelRings } from '../../../src/geometry/compound-bevel.js';
import { validateCommandStream } from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { stream, geometry, geometryError } from './linerule-helpers.js';

const source = (limit = 'miterlimit 2') =>
  `startshape S\nrule S {MOVETO {} LINETO(P) {z 1}}\nrule P {CONTOUR {VERTEX {} VERTEX {x .1 y 1} VERTEX {y 2} VERTEX {x -.1 y 1} CLOSE} CAP BEVEL {width .1 depth .1 segments 4 permissive true ${limit}}}`;

it('[LANG-R030] parses and validates optional limits without changing omission', () => {
  expect(parse(source()).ok).toBe(true);
  expect(stream(source()).lineProfiles?.P?.bevel?.miterlimit).toBe(2);
  expect(stream(source('')).lineProfiles?.P?.bevel).not.toHaveProperty('miterlimit');
  for (const field of [
    'miterlimit 0',
    'miterlimit .9',
    'miterlimit 2 miterlimit 3',
    'miterlimit true',
  ])
    expect(parse(source(field)).ok).toBe(false);
  const bad = JSON.parse(JSON.stringify(stream(source())));
  bad.lineProfiles.P.bevel.miterlimit = 0.5;
  expect(validateCommandStream(bad).ok).toBe(false);
});

it('[GEO-R043] clips acute miters into two points on the limiting line and edge offsets', () => {
  const p = stream(source()).lineProfiles?.P;
  if (!p) throw Error('profile');
  const before = JSON.stringify(p);
  const limited = compoundBevelRings(p, 1);
  const ring = limited.contourRings[0]?.[0];
  if (!ring) throw Error('ring');
  expect(ring).toHaveLength(6);
  const bottom = ring.filter((v) => Math.abs(v.position[1] - 0.2) < 1e-6);
  expect(bottom).toHaveLength(2);
  for (const v of bottom) {
    expect(Math.abs(v.position[0])).toBeCloseTo((Math.sqrt(1.01) - 0.2) * 0.1, 6);
    expect(v.position[1]).toBeCloseTo(0.2, 6);
  }
  expect(JSON.stringify(p)).toBe(before);
  expect(geometryError(source().replace('permissive true', 'permissive false'))).toBe('GEO-E005');
});

it('[GEO-R044] emits finite reproducible expanded bands and transported cap wedges', () => {
  const s = source();
  const g = geometry(s);
  expect(g.positions).toEqual(geometry(s).positions);
  expect(g.positions).toEqual(geometry(s, 1).positions);
  for (const a of [g.positions, g.normals]) expect(a.every(Number.isFinite)).toBe(true);
  expect(g.positions.length).toBeGreaterThan(geometry(source('')).positions.length);
  let caps = 0;
  for (let i = 0; i < g.positions.length; i += 12)
    if ([i + 2, i + 6, i + 10].every((j) => Math.abs(g.positions[j] ?? 1) < 1e-6)) caps++;
  expect(caps).toBe(4);
});

it('[GEO-R043] [GEO-R044] clips clockwise hole joins and appends the two cap wedges', () => {
  const s = source()
    .replace(
      'rule P {',
      'rule P { CONTOUR {VERTEX {x -3 y -3} VERTEX {x 3 y -3} VERTEX {x 3 y 3} VERTEX {x -3 y 3} CLOSE} ',
    )
    .replace(
      'VERTEX {} VERTEX {x .1 y 1} VERTEX {y 2} VERTEX {x -.1 y 1}',
      'VERTEX {x -.1 y 1} VERTEX {y 2} VERTEX {x .1 y 1} VERTEX {}',
    );
  const profile = stream(s).lineProfiles?.P;
  if (!profile) throw Error('profile');
  const bounded = compoundBevelRings(profile, 1);
  const raw = stream(s.replace('miterlimit 2', '')).lineProfiles?.P;
  if (!raw) throw Error('profile');
  const unbounded = compoundBevelRings(raw, 1);
  expect(bounded.contourRings[1]?.[0]).toHaveLength(6);
  expect(bounded.caps.triangles.length).toBe(unbounded.caps.triangles.length + 2);
  const points = bounded.contourRings[1]?.[0] ?? [];
  expect(points.filter((p) => Math.abs(p.position[1] + 0.2) < 1e-6)).toHaveLength(2);
});
