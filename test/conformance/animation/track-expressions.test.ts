import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { fakeBackend } from '../api/helpers.js';
import { ok, vertexPositions } from '../evaluator/helpers.js';
import { lowerFail, lowerOk, parseOk } from '../params/helpers.js';
import { expectReference, posed, reference, scene } from './retained-helpers.js';

it('[LANG-R038] parses contextual track expressions with exact spans', () => {
  expect(parseOk('rule A = ~T').statements[0]).toEqual({
    kind: 'trackExpression',
    name: 'A',
    track: 'T',
    inverse: true,
    span: { start: 0, end: 11, line: 1, column: 1 },
    trackSpan: { start: 10, end: 11, line: 1, column: 11 },
  });
  const s = 'rule position = resample\nrule SITES = resample(M.Path, $N) // end';
  const [alias, item] = parseOk(s).statements;
  expect(alias).toMatchObject({ name: 'position', track: 'resample' });
  if (item?.kind !== 'trackExpression' || !item.intervals) throw Error('missing expression');
  expect(s.slice(item.span.start, item.span.end)).toBe('rule SITES = resample(M.Path, $N)');
  expect(s.slice(item.trackSpan.start, item.trackSpan.end)).toBe('M.Path');
  expect(s.slice(item.intervals.span.start, item.intervals.span.end)).toBe('$N');
  for (const component of ['position', 'rotation', 'scale', 'color', 'weight']) {
    expect(parseOk(`rule A = ${component}(T)`).statements[0]).toMatchObject({
      track: 'T',
      component,
    });
  }
});

it('[LANG-R038] rejects malformed syntax, modifiers and invalid literal counts', () => {
  for (const rhs of [
    '',
    '~~T',
    'T {}',
    'T fps 2',
    'T : B',
    'connect(T,G,)',
    'rotation(T,T)',
    'position(resample(T,4)',
    'resample(T)',
    'resample(T,4,5)',
    '~position(T,)',
    'T cyclic',
    '\nT',
    'scale(\nT)',
  ]) {
    const result = parse(`rule A = ${rhs}`);
    expect(result.diagnostics[0]?.code, rhs).toBe('LANG-E014');
  }
  expect(parse('rule A = resample(T,0)').diagnostics[0]).toMatchObject({
    code: 'LANG-E013',
    span: { line: 1, column: 21 },
  });
  expect(parse('rule BEZIERTO = T').diagnostics[0]?.code).toBe('LANG-E015');
});

it('[LANG-R039] binds forward aliases without recursive expansion or AST mutation', () => {
  const text = [
    'rule S * A0 {VERTEX {}}',
    ...Array.from({ length: 12000 }, (_, i) => `rule A${i} = A${i + 1}`),
    'rule A12000 {FRAME {}}',
  ].join('\n');
  const ast = parseOk(text);
  const a = lowerProgram(ast, text);
  if (!a.ok) throw Error(JSON.stringify(a.diagnostics));
  expect(a.document.scene.rules[0]?.iterators[0]?.name).toBe('A12000');
  expect(a.document.scene.rules).toHaveLength(2);
  expect(ast.statements[0]).toMatchObject({ iterators: [{ name: 'A0' }] });
});

it('[LANG-R039] diagnoses invalid dependencies, compositions and consumers before evaluation', () => {
  const root = 'rule T {FRAME {}}\nrule A = T\nrule ALIAS = A\n';
  for (const bad of [
    'rule B = missing',
    'rule B = B',
    'rule B = C\nrule C = ~B',
    'rule A = T',
    'rule A {}',
    'selector A sequential',
    'isosurface A { xyz -1 1 4 function { x } }',
    'rule B = ~A\nrule C = position(B)',
    'rule B = ~A\nrule C : ~B {}',
    'rule B = scale(A)\nrule C * rotation(B) {}',
    'rule B = resample(T,3)\nrule C = resample(B,4)',
    'startshape A',
    'linerule A',
    'camerarule A',
    'cameratarget A',
    'lightrule A',
    'rule S { 2*{} BALL { ALIAS {} } }',
    'rule S { sample(A,0) {} }',
    'rule S { LINETO(A) {} }',
    'rule S {RAILWARP(T,A) {}}',
    'rule S * T : connect(A) { ALIAS {} }',
  ]) {
    expect(lowerFail(root + bad), bad).toMatchObject({
      code: 'LANG-E016',
      sourceId: 0,
      span: expect.anything(),
    });
  }
  expect(
    lowerFail('import "part" as Kit', { resolver: { resolve: () => 'rule X = MISSING' } }),
  ).toMatchObject({
    code: 'LANG-E016',
    sourceId: 1,
    span: { line: 1, column: 10 },
    message: expect.stringContaining('Kit.MISSING'),
  });
});

it('[IR-R043] emits ordinary iterator IR with module-local counts, components and suffixes', () => {
  const part =
    'param int N = 2 [1,8]\nrule SITES = resample(T,$N)\nrule T {FRAME {} FRAME {x 1}}\nrule M * SITES {}';
  const resolver = {
    resolve: () => part,
    resolveParams: (key: string) => ({ N: key === 'a' ? 3 : 4 }),
  };
  const text =
    'rule S * BACK : connect(G, 2) : B.SITES {}\nrule BACK = ~POINTS\nrule POINTS = position(A.SITES)\nimport "a" as A\nimport "b" as B\nrule G {FRAME {}}';
  const { document } = lowerOk(text, { resolver, params: { 'B.N': 6 } });
  expect(document.scene.rules[0]?.iterators).toEqual([
    {
      mode: 'iterate',
      name: 'A.T',
      intervals: 3,
      component: 'position',
      inverse: true,
      connections: [{ name: 'G', radius: 2 }],
    },
    { mode: 'attach', name: 'B.T', intervals: 6 },
  ]);
  expect(document.scene.rules.find((r) => r.name === 'A.M')?.iterators[0]).toEqual({
    mode: 'iterate',
    name: 'A.T',
    intervals: 3,
  });
  expect(parseDocument(serializeDocument(document)).value).toEqual(document);
});

it('[IR-R043] validates counts even for unused expressions', () => {
  for (const [decl, code] of [
    ['param float N = 1.5', 'LANG-E013'],
    ['param live float N = 2 [1,4]', 'PARAM-E005'],
    ['param bool N = true', 'PARAM-E002'],
    ['', 'PARAM-E003'],
  ]) {
    expect(lowerFail(`${decl}\nrule A = resample(T,$N)\nrule T {}`).code).toBe(code);
  }
});

function positions(text: string, t = 0) {
  return vertexPositions(ok(evaluate(scene(text), { seed: 3, t, rng: createMulberry32() })));
}

it('[ANIM-R083] preserves indexed, paired and timed loop semantics', () => {
  const model =
    'startshape S\nrule PATH fps 2 cyclic {FRAME {} FRAME {x 1} FRAME {y 1} FRAME {x -1} FRAME {y -1}}\nrule P = resample(PATH,4)\nrule POINTS = position(P)\n';
  expect(positions(`${model}rule S * POINTS {VERTEX {}}`)).toEqual([
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
  ]);
  expect(positions(`${model}rule S * P : ~POINTS {VERTEX {}}`)).toEqual(Array(4).fill([0, 0, 0]));
  expect(positions(`${model}rule S : POINTS {VERTEX {}}`, 1.75)).toEqual([[0, 0.5, 0]]);
  expect(positions(`${model}rule S : POINTS {VERTEX {}}`, 2)).toEqual([[0, 0, 0]]);
});

it('[ANIM-R083] inverts after interpolation and preserves retained playback across seeks', () => {
  const header = 'startshape S\nduration 2\nrule T fps 1 {FRAME {} FRAME {x 2 rz 90 s 2}}\n';
  const named = `${header}rule BACK = ~T\n`;
  const cancel = positions(`${named}rule S : T : BACK {VERTEX {x 1}}`, 0.5)[0];
  expect(cancel?.[0]).toBeCloseTo(1, 10);
  expect(cancel?.[1]).toBeCloseTo(0, 10);
  const body = ' {VERTEX {} VERTEX {x 1} VERTEX {y 1}}';
  const backend = fakeBackend();
  const view = createModeler({ backend });
  // A changing scale is outside the rigid contract for this triangle.
  const scaled = view.compile(`${header}rule S : ~T${body}`);
  expect(scaled.diagnostics[0]?.code).toBe('ANIM-E005');
  expect(view.compile(`${named}rule S : BACK${body}`)).toEqual(scaled);
  const rigid = header.replace(' s 2', '');
  expect(view.compile(`${rigid}rule BACK = ~T\nrule S : BACK${body}`)).toEqual({
    ok: true,
    diagnostics: [],
  });
  for (const t of [0.5, 1, 0, 0.75, 0.5]) {
    view.seek(t);
    const mesh = backend.state.uploads[0];
    const frame = backend.state.renders.at(-1);
    if (!mesh || !frame) throw Error('missing render');
    expectReference(posed(mesh, frame), reference(`${rigid}rule S : ~T${body}`, t));
  }
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R083] preserves component values, source choices and lazy resampling', () => {
  const tracks = `startshape S
rule T { FRAME { x 1 ry 20 s .6 R .2 u .5 } }
rule T { FRAME { x 2 ry 60 s .8 G .6 v .9 } }
`;
  for (const component of ['position', 'rotation', 'scale', 'color', 'weight']) {
    const inline = `${tracks}rule S * ${component}(T) { VERTEX {} }`;
    const named = `${tracks}rule UNUSED = resample(T,1000000)
rule ORIGINAL = T
rule VALUE = ${component}(ORIGINAL)
rule S * VALUE { VERTEX {} }`;
    const run = (source: string) =>
      ok(evaluate(scene(source), { seed: 7, t: 0, rng: createMulberry32() })).commands;
    expect(run(named)).toEqual(run(inline));
  }
});
