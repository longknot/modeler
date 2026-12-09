import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { buildGeometry } from '../../../src/geometry/index.js';
import { validateCommandStream } from '../../../src/ir/index.js';
import { lowerProgram } from '../../../src/language/index.js';
import { parse } from '../../../src/language/index.js';
import { stream, evaluateSource, geometry, geometryError } from './linerule-helpers.js';

const square =
  'VERTEX { x -1 y -1 } VERTEX { x 1 y -1 } VERTEX { x 1 y 1 } VERTEX { x -1 y 1 } CLOSE';
const hole =
  'VERTEX { x -.5 y -.5 } VERTEX { x -.5 y .5 } VERTEX { x .5 y .5 } VERTEX { x .5 y -.5 } CLOSE';
const source = (body: string, mode = 'dfs') =>
  `evalmode ${mode}\nstartshape MAIN\nrule MAIN { LINETO(P) { z 1 } LINETO(P) { z 1 } }\nrule P { ${body} }`;

it('[LANG-R024] parses contour blocks and rejects missing bodies', () => {
  expect(parse(source(`CONTOUR { ${square} } CAP`)).ok).toBe(true);
  expect(parse(source('CONTOUR')).ok).toBe(false);
  expect(parse(source('CONTOUR(P) {}')).ok).toBe(false);
  expect(
    stream('startshape MAIN\nrule MAIN { CONTOUR }\nrule CONTOUR { VERTEX }').commands,
  ).toHaveLength(1);
});
it('[EVAL-R022] isolates contours and rejects ambiguous scopes', () => {
  for (const mode of ['dfs', 'bfs']) {
    const s = stream(
      `${source('CONTOUR { x 2 HELPER CLOSE } CONTOUR { VERTEX }', mode)}\nrule HELPER { VERTEX VERTEX { x 1 } }`,
    );
    const p = s.lineProfiles?.P;
    expect(p?.contours?.map((c) => c.points.length)).toEqual([2, 1]);
    expect(p?.contours?.[1]?.points[0]?.position).toEqual([0, 0, 0]);
  }
  for (const body of [
    'CONTOUR { CONTOUR {} }',
    'VERTEX CONTOUR {}',
    'CONTOUR {} VERTEX',
    'CLOSE CONTOUR {}',
    'CONTOUR {} CLOSE',
    'CONTOUR { CAP }',
    'CONTOUR { POP }',
  ]) {
    expect(evaluateSource(source(body)).ok).toBe(false);
  }
  expect(geometryError(source('CONTOUR { VERTEX } CAP'))).toBe('GEO-E005');
  expect(stream('startshape MAIN\nrule MAIN { CONTOUR { MISSING } }').commands).toHaveLength(0);
});
it('[IR-R034] validates compound profile shape and tuples', () => {
  const s = stream(source(`CONTOUR { ${square} } CAP`));
  expect(validateCommandStream(s).ok).toBe(true);
  const p = s.lineProfiles?.P;
  expect(validateCommandStream({ ...s, lineProfiles: { P: { ...p, points: [{}] } } }).ok).toBe(
    false,
  );
  const bad = structuredClone(s);
  const point = bad.lineProfiles?.P?.contours?.[0]?.points[0];
  if (!point) throw Error('missing point');
  Object.assign(point, { position: [Number.NaN, 0, 0] });
  const checked = validateCommandStream(bad);
  expect(checked.ok ? '' : checked.diagnostics[0]?.code).toBe('IR-E003');
});
it('[GEO-R027] connects independent contours and rejects invalid loops', () => {
  expect(
    geometry(
      source('CONTOUR { VERTEX VERTEX { x 1 } } CONTOUR { VERTEX { y 2 } VERTEX { x 1 y 2 } }'),
    ).positions.length / 12,
  ).toBe(8);
  for (const body of [
    `CONTOUR { ${square} } CONTOUR { ${square} }`,
    `CONTOUR { z 1 ${square} }`,
    'CONTOUR { VERTEX CLOSE }',
  ]) {
    expect(geometryError(source(body))).toBe('GEO-E005');
  }
});
it('[GEO-R028] preserves hollow caps and disconnected components', () => {
  const mesh = geometry(source(`CONTOUR { ${square} } CONTOUR { ${hole} } CAP`));
  // 32 wall triangles, 8 triangles at each hollow cap.
  expect(mesh.positions.length / 12).toBe(48);
  let volume = 0;
  for (let i = 0; i < mesh.positions.length; i += 12) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 1, 2, 4, 5, 6, 8, 9, 10].map(
      (j) => mesh.positions[i + j] ?? Number.NaN,
    ) as [number, number, number, number, number, number, number, number, number];
    volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }
  expect(Math.abs(volume)).toBeCloseTo(6);
  expect(
    geometry(source(`CONTOUR { ${square} } CONTOUR { x 4 ${square} } CAP`)).positions.length / 12,
  ).toBe(40);
});

it('[EVAL-R022] preserves depth and frontier limits inside contour helpers', () => {
  const input = `${source('CONTOUR { HELPER }')}\nrule HELPER { HELPER }`;
  const parsed = parse(input);
  if (!parsed.ok) throw Error('parse');
  const lowered = lowerProgram(parsed.ast, input);
  if (!lowered.ok) throw Error('lower');
  for (const limits of [
    { depth: 3, stack: 100 },
    { depth: 100, stack: 3 },
  ]) {
    const r = evaluate(lowered.document.scene, { seed: 0, t: 0, rng: createMulberry32(), limits });
    expect(r.ok ? '' : r.diagnostics[0]?.code).toBe('EVAL-E003');
  }
});
it('[GEO-R027] ignores redundant same-winding boundaries', () => {
  const sameWinding = square.replaceAll('1', '.5');
  expect(
    geometry(source(`CONTOUR { ${square} } CONTOUR { ${sameWinding} } CAP`)).positions.length / 12,
  ).toBe(20);
});

it('[GEO-R027] preserves endpoint bones and additive point attributes', () => {
  const original = stream(source(`CONTOUR { R .2 u .3 ${square} } CAP`));
  const commands = original.commands.map((c) =>
    c.kind === 'segment' ? { ...c, from: { ...c.from, bone: 2 }, to: { ...c.to, bone: 3 } } : c,
  );
  const built = buildGeometry({ ...original, commands });
  if (!built.ok) throw Error('build failed');
  expect(new Set(built.buffers.bones)).toEqual(new Set([2, 3]));
  for (let i = 0; i < built.buffers.colors.length; i += 4)
    expect(built.buffers.colors[i]).toBeCloseTo(0.2);
  for (let i = 0; i < built.buffers.weights.length; i += 4)
    expect(built.buffers.weights[i]).toBeCloseTo(0.3);
});
it('[GEO-R027] rejects touching, crossing and mixed open/closed boundaries', () => {
  for (const body of [
    `CONTOUR { ${square} } CONTOUR { x 2 ${square} }`,
    `CONTOUR { ${square} } CONTOUR { x 1 ${square} }`,
    `CONTOUR { ${square} } CONTOUR { VERTEX VERTEX { x 2 } }`,
  ])
    expect(geometryError(source(body))).toBe('GEO-E005');
});
