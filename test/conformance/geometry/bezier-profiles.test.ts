import { expect, it } from 'vitest';
import {
  parseDocument,
  serializeDocument,
  validateCommandStream,
  validateDocument,
} from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { stream, geometry, geometryError } from './linerule-helpers.js';

const sweep = (body: string) => `startshape MAIN
rule MAIN { MOVETO {} LINETO(P) {z 1} }
rule P { ${body} }`;
const arch = 'BEZIERTO(0,1,1,1,1,0,2)';
const petal = 'VERTEX {} BEZIERTO(-1,.5,-.8,2,0,3) BEZIERTO(.8,2,1,.5,0,0)';
const points = (body: string) => stream(sweep(body)).lineProfiles?.P?.points ?? [];

function parsed(source: string) {
  const result = parse(source);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.ast;
}

it('[LANG-R034] keeps argument spans and honors exact forward rule shadowing', () => {
  const call = 'bezierTo(-.5,+1,2,3,$Width,0)';
  const src = `rule P { VERTEX ${call} }`;
  const rule = parsed(src).statements[0];
  const cmd = rule?.kind === 'rule' && rule.body.items[1];
  if (!cmd || cmd.kind !== 'command') throw Error('missing command');
  expect(src.slice(cmd.span.start, cmd.span.end)).toBe(call);
  expect(cmd.name).toBe('bezierTo');
  expect(cmd.body).toBeNull();
  expect(cmd.bezier?.map((arg) => [arg.kind, src.slice(arg.span.start, arg.span.end)])).toEqual([
    ['number', '-.5'],
    ['number', '+1'],
    ['number', '2'],
    ['number', '3'],
    ['paramref', '$Width'],
    ['number', '0'],
  ]);
  const mixed = `${sweep('BEZIERTO {} bezierto(0,1,1,1,1,0,2)')}\nrule BEZIERTO { VERTEX }`;
  expect(stream(mixed).lineProfiles?.P?.points).toHaveLength(3);
});

it('[LANG-R034] rejects malformed calls at their source location', () => {
  for (const [body, code] of [
    ['BEZIERTO', 'LANG-E014'],
    ['BEZIERTO(1,2,3,4,5)', 'LANG-E014'],
    ['BEZIERTO(1 2,3,4,5,6)', 'LANG-E014'],
    ['BEZIERTO(1,2,3,4,5,6,2,1)', 'LANG-E014'],
    ['BEZIERTO(-$X,1,1,1,1,1)', 'LANG-E014'],
    ['BEZIERTO(1e400,1,1,1,1,1)', 'LANG-E012'],
    [`${arch} {}`, 'LANG-E009'],
  ]) {
    expect(parse(sweep(String(body))).diagnostics[0]).toMatchObject({ code, span: { line: 3 } });
  }
  for (const n of ['0', '-1', '1.5', '257']) {
    const src = sweep(`BEZIERTO(0,1,1,1,1,0,${n})`);
    expect(parse(src).diagnostics[0]).toMatchObject({
      code: 'LANG-E009',
      span: { start: src.lastIndexOf(n) },
    });
  }
});

it('[IR-R040] [PARAM-R006] binds numeric arguments with spans and round trips the resolved tuple', () => {
  const src = `param float Height = .8\nparam int Steps = 12\n${sweep('VERTEX BEZIERTO(0,$Height,1,$Height,1,0,$Steps) BEZIERTO(1,-1,2,-1,2,0)')}`;
  const ast = parsed(src);
  const lowered = lowerProgram(ast, src, { params: { Height: 2, Steps: 8 } });
  if (!lowered.ok) throw Error(JSON.stringify(lowered.diagnostics));
  const doc = lowered.document;
  const items = doc.scene.rules[1]?.body.items;
  expect(items?.[1]).toMatchObject({
    bezier: [0, 2, 1, 2, 1, 0, 8],
    source: { start: src.indexOf('BEZIERTO') },
  });
  expect(items?.[2]).toMatchObject({ bezier: [1, -1, 2, -1, 2, 0, 16] });
  expect(parseDocument(serializeDocument(doc))).toMatchObject({ ok: true, value: doc });
  expect(lowerProgram(ast, src, { params: { Steps: 257 } }).diagnostics[0]).toMatchObject({
    code: 'LANG-E013',
    span: { start: src.indexOf('$Steps') },
  });
  for (const [decl, code] of [
    ['', 'PARAM-E003'],
    ['param bool Flag = true', 'PARAM-E002'],
  ]) {
    const bad = `${decl}\n${sweep('VERTEX BEZIERTO(0,$Flag,1,1,1,0)')}`;
    expect(lowerProgram(parsed(bad), bad).diagnostics[0]).toMatchObject({
      code,
      span: { start: bad.indexOf('$Flag') },
    });
  }
});

it('[IR-R040] rejects invalid metadata and ownership in serialized scenes', () => {
  const src = sweep(`VERTEX ${arch}`);
  const result = lowerProgram(parsed(src), src);
  if (!result.ok) throw Error('lowering failed');
  const check = (patch: object) => {
    const doc = structuredClone(result.document);
    Object.assign(doc.scene.rules[1]?.body.items[1] ?? {}, patch);
    return validateDocument(doc).diagnostics[0]?.code;
  };
  for (const bad of [
    { bezier: undefined },
    { name: 'VERTEX' },
    { body: { items: [] } },
    { profile: 'P' },
    { bezier: [] },
    ...[0, 257, 2.1, '2'].map((n) => ({ bezier: [0, 1, 1, 1, 1, 0, n] })),
  ])
    expect(check(bad)).toBe('IR-E002');
  expect(check({ bezier: [0, 1, 1, Number.POSITIVE_INFINITY, 1, 0, 2] })).toBe('IR-E003');
});

it('[EVAL-R028] samples local cubics from the last emitted point without moving the frame', () => {
  const p = points(`VERTEX R 1 u 1 ${arch} BEZIERTO(1,-1,2,-1,2,0,2) VERTEX {x 3}`);
  expect(p.map((v) => v.position)).toEqual([
    [0, 0, 0],
    [0.5, 0.75, 0],
    [1, 0, 0],
    [1.5, -0.75, 0],
    [2, 0, 0],
    [3, 0, 0],
  ]);
  expect(p[1]?.color).toEqual([0.5, 0, 0, 0]);
  expect(p[1]?.weight).toEqual([0.5, 0, 0, 0]);
  expect(p[2]?.weight).toEqual([1, 0, 0, 0]);
  const src = `${sweep('VERTEX {x 2} ARC {x 2 rz 90 s 2}')}\nrule ARC { ${arch} }`;
  const transformed = stream(src).lineProfiles?.P?.points;
  expect(transformed?.[1]?.position[0]).toBeCloseTo(0.5);
  expect(transformed?.[1]?.position[1]).toBeCloseTo(1);
  expect(transformed?.[2]?.position[1]).toBeCloseTo(2);
  expect(stream(src).lineProfiles?.P?.points).toEqual(transformed);
  expect(stream(`startshape M\nlightrule M\nrule M { ${arch} }`).commands).toHaveLength(0);
});

it('[EVAL-R029] closes the seam once and derives unit side normals while preserving authored normals', () => {
  const closed = points(`${petal} CLOSE CAP`);
  expect(closed).toHaveLength(32);
  expect(points(petal)).toHaveLength(33);
  expect(closed[0]?.normal[1]).toBeCloseTo(-1);
  expect(closed[16]?.normal[1]).toBeCloseTo(1);
  for (const p of closed) expect(Math.hypot(...p.normal)).toBeCloseTo(1);
  expect(points(`VERTEX {ry 90} ${arch}`)[0]?.normal[0]).toBeCloseTo(1);
  expect(points(`VERTEX ${arch}`)[1]?.normal).toEqual([0, -1, 0]);
  expect(points('VERTEX BEZIERTO(0,0,1,0,1,0,1)')).toHaveLength(2);
  const triangle = points('VERTEX VERTEX {x 1} VERTEX {y 1} BEZIERTO(1,1,1,1,0,0,1) CLOSE');
  expect(triangle).toHaveLength(3);
  expect(triangle[2]?.normal[2]).toBe(0);
  expect(triangle[2]?.normal[1]).toBeGreaterThan(0);
});

it('[EVAL-R029] keeps clockwise winding independent of profile translation', () => {
  const square =
    'VERTEX BEZIERTO(0,0,0,1,0,1,1) BEZIERTO(0,1,1,1,1,1,1) BEZIERTO(1,1,1,0,1,0,1) CLOSE';
  const normal = points(`x 1e8 y 1e8 ${square}`)[0]?.normal;
  expect(normal).toEqual(points(square)[0]?.normal);
  expect(normal?.[0]).toBeCloseTo(-Math.SQRT1_2);
});

it('[EVAL-R029] rejects invalid starts, nonplanar controls, degenerate edges and excess samples', () => {
  for (const body of [
    arch,
    `VERTEX CLOSE ${arch}`,
    `VERTEX {z 1} ${arch}`,
    `VERTEX rx 90 ${arch}`,
    'VERTEX BEZIERTO(0,0,0,0,0,0)',
    'VERTEX BEZIERTO(0,1,1,1,0,0,1) CLOSE',
    'VERTEX s 1e308 BEZIERTO(2,0,1,2,0,0)',
    `CONTOUR { VERTEX ${arch} } CONTOUR { ${arch} }`,
    '33*{} CONTOUR { VERTEX BEZIERTO(0,1,1,1,1,0,256) }',
  ])
    expect(geometryError(sweep(body)), body).toBe('GEO-E005');
  expect(
    stream(sweep('32*{} CONTOUR { VERTEX BEZIERTO(0,1,1,1,1,0,256) }')).lineProfiles?.P?.contours,
  ).toHaveLength(32);
});

it('[EVAL-R028] [EVAL-R029] [EVAL-R024] interpolates rail u and isolates the warp source', () => {
  const src = `${sweep(
    'RAILWARP(A,B) {UVRECT(0,0,1,1) VERTEX {x .1 y .1} BEZIERTO(.2,.2,.6,.2,.9,.1,4) VERTEX {x .5 y .9} CLOSE} CAP',
  )}\nrule A {VERTEX u 1 BEZIERTO(.2,.1,.8,.1,1,0,4)} rule B {VERTEX {y 1} VERTEX {x 1 y 1 u 1}}`;
  expect(geometry(src).positions.length).toBeGreaterThan(0);
  expect(geometryError(src.replace('u 1 BEZIERTO', 'BEZIERTO'))).toBe('GEO-E005');
});

it('[GEO-R073] sweeps the two-cubic petal with exactly one seam and two filled caps', () => {
  const src = sweep(`${petal} CLOSE CAP`);
  expect(validateCommandStream(stream(src)).ok).toBe(true);
  expect(geometry(src).positions.length / 12).toBe(124);
  const bare = `startshape M\nlinerule P\nrule M {LINETO {z 1}}\nrule P { ${petal} CLOSE CAP }`;
  expect(geometry(bare).positions).toEqual(geometry(src).positions);
});

it('[GEO-R073] [EVAL-R029] preserves a curved hole inside a straight outer boundary', () => {
  const src =
    sweep(`CONTOUR { VERTEX {x -2 y -1} VERTEX {x 2 y -1} VERTEX {x 2 y 4} VERTEX {x -2 y 4} CLOSE }
   CONTOUR { ${petal} CLOSE } CAP`);
  const p = stream(src).lineProfiles?.P?.contours;
  expect(p?.map((c) => c.points.length)).toEqual([4, 32]);
  expect(p?.[1]?.points[0]?.normal[1]).toBeCloseTo(1);
  expect(geometry(src).positions.length / 12).toBe(144);
});
