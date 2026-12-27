import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { compileGeometry } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { lowerFail, lowerOk, parseOk } from '../params/helpers.js';
import { stream, geometry, geometryError } from './linerule-helpers.js';

const ribbon = 'rule EDGE { VERTEX {x -1 R .2 u .1} VERTEX {x 1 G .7 u .9} }';
const section = `rule EDGE {
  CONTOUR { VERTEX {x -1 y -1} VERTEX {x 1 y -1} VERTEX {x 1 y 1} VERTEX {x -1 y 1} CLOSE }
  CONTOUR { VERTEX {x -.5 y -.5} VERTEX {x -.5 y .5} VERTEX {x .5 y .5} VERTEX {x .5 y -.5} CLOSE }
  CAP
}`;

it('[LANG-R042] parses profile bindings, contextual identifiers and exact inline spans', () => {
  const text =
    'rule WALL = profile(Kit.Edge) // source\nrule S { lineto(profile(WALL)) {z 1} ALINETO(profile) }';
  const [binding, rule] = parseOk(text).statements;
  expect(binding).toEqual({
    kind: 'profileExpression',
    name: 'WALL',
    profile: 'Kit.Edge',
    profileSpan: { start: 20, end: 28, line: 1, column: 21 },
    span: { start: 0, end: 29, line: 1, column: 1 },
  });
  if (rule?.kind !== 'rule') throw Error('missing rule');
  const [cmd] = rule.body.items;
  if (cmd?.kind !== 'command') throw Error('missing command');
  expect(cmd.profile).toBe('WALL');
  expect(text.slice(cmd.span.start, cmd.span.end)).toBe('lineto(profile(WALL)) {z 1}');
  expect(rule.body.items[1]).toMatchObject({ profile: 'profile' });
  expect(parseOk('rule profile { FRAME {} }\nrule NAME = profile').statements[1]).toMatchObject({
    kind: 'trackExpression',
    track: 'profile',
  });
  expect(
    geometry('startshape S\nrule S {LINETO(profile) {z 1}}\nrule profile {VERTEX {} VERTEX {x 1}}')
      .positions.length,
  ).toBe(24);
});

it('[LANG-R042] rejects invalid profile expressions with diagnostics at the offending token', () => {
  for (const rhs of [
    'profile()',
    'profile(A,B)',
    'profile(profile(A))',
    'profile(A',
    'Profile(A)',
    'profile(A) {}',
    'profile(\nA)',
    '~profile(A)',
  ]) {
    expect(parse(`rule P = ${rhs}`).diagnostics[0]?.code, rhs).toBe('LANG-E014');
  }
  expect(parse('rule S {LINETO(profile())}').diagnostics[0]).toMatchObject({
    code: 'LANG-E014',
    span: { line: 1, column: 24 },
  });
  expect(parse('rule S {MOVETO(profile(P))}').diagnostics[0]?.code).toBe('LANG-E009');
  expect(parse('rule BALL = profile(P)').diagnostics[0]?.code).toBe('LANG-E015');
});

it('[LANG-R043] rejects cycles, collisions and wrong kinds even in unused bindings and nested consumers', () => {
  const root = `${ribbon}\nrule W = profile(EDGE)\nrule WALL = W\nrule T {FRAME {}}\nrule PATH = T\n`;
  for (const bad of [
    'rule NO = profile(missing)',
    'rule NO = profile(NO)',
    'rule C = D\nrule D = profile(C)',
    'rule W = EDGE',
    'rule W = profile(EDGE)',
    'rule W {}',
    'selector W sequential',
    'isosurface W {xyz -1 1 4 function {x}}',
    'rule BAD = profile(PATH)',
    'rule BAD = rotation(WALL)',
    'rule BAD = ~W',
    'rule BAD = resample(W,4)',
    'rule BAD = connect(T,W)',
    'rule BAD = connect(W,T)',
    'rule BAD = connect(T,connect(T,W))',
    'rule M * W {}',
    'rule M : WALL {}',
    'rule M * T : connect(W) {}',
    'startshape W',
    'lightrule W',
    'camerarule W',
    'cameratarget W',
    'linerule PATH',
    'rule M {2*{} BALL { WALL {} }}',
    'rule M {sample(W,1) {}}',
    'rule M {RAILWARP(W,T) {}}',
    'rule M {LINETO(profile(PATH)) {}}',
  ])
    expect(lowerFail(root + bad), bad).toMatchObject({
      code: 'LANG-E016',
      sourceId: 0,
      span: expect.anything(),
    });
  expect(
    lowerFail('import "part" as Kit', { resolver: { resolve: () => 'rule W = profile(MISSING)' } }),
  ).toMatchObject({
    sourceId: 1,
    span: { line: 1, column: 18 },
    message: expect.stringContaining('Kit.MISSING'),
  });
});

it('[LANG-R043] follows a deep forward chain without changing ordinary bare track aliases', () => {
  const text = [
    'rule S {LINETO(P0) {z 1}}',
    ...Array.from({ length: 12000 }, (_, i) => `rule P${i} = P${i + 1}`),
    'rule P12000 = profile(EDGE)',
    ribbon,
  ].join('\n');
  expect(lowerOk(text).document.scene.rules[0]?.body.items[0]).toMatchObject({ profile: 'EDGE' });
  expect(lowerFail(`rule M {LINETO(P) {}}\nrule P = EDGE\n${ribbon}`).code).toBe('LANG-E016');
});

it('[IR-R045] resolves qualified defaults, nested rules and explicit selectors without rewriting source', () => {
  const part = `linerule LOCAL
rule LOCAL = profile(EDGE)
rule BAR { 2*{} LINETO {z 1} }
${ribbon}`;
  const source = `import "one" as One
import "two" as Two
linerule DEFAULT
rule DEFAULT = profile(One.LOCAL)
rule OTHER = Two.LOCAL
startshape S
rule S { One.BAR {} LINETO(One.LOCAL) {z 1} ALINETO(profile(OTHER)) {z 1} }`;
  const resolver = { resolve: () => part };
  const ast = parseOk(source);
  const result = lowerProgram(ast, source, { resolver });
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  const { document } = result;
  expect(ast).toEqual(parseOk(source));
  expect(document.scene.settings.linerule).toBe('One.EDGE');
  expect(document.scene.rules.map((r) => r.name)).toEqual([
    'One.BAR',
    'One.EDGE',
    'Two.BAR',
    'Two.EDGE',
    'S',
  ]);
  expect(document.scene.rules[0]?.body.items[0]).toMatchObject({
    body: { items: [{ profile: 'One.EDGE', source: { sourceId: 1 } }] },
  });
  expect(document.scene.rules.at(-1)?.body.items).toMatchObject([
    { name: 'One.BAR' },
    { profile: 'One.EDGE' },
    { profile: 'Two.EDGE', source: { sourceId: 0 } },
  ]);
  expect(parseDocument(serializeDocument(document)).value).toEqual(document);
  const r = evaluate(document.scene, { seed: 1, t: 0, rng: createMulberry32() });
  if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
  expect(Object.keys(r.stream.lineProfiles ?? {})).toEqual(['Two.EDGE']);
  expect(r.stream.lineProfile?.points).toHaveLength(2);
});

it('[GEO-R075] keeps a continuous capped hollow sweep through two aliases and its original profile', () => {
  const names = 'rule A = profile(EDGE)\nrule B = A\n';
  const direct = `startshape S
rule S { MOVETO {} LINETO(EDGE) {z 1} LINETO(EDGE) {z 1} LINETO(EDGE) {z 1} }
${section}`;
  const aliased =
    names + direct.replace('LINETO(EDGE) {z 1} LINETO(EDGE)', 'LINETO(A) {z 1} LINETO(B)');
  const evaluated = stream(aliased);
  expect(Object.keys(evaluated.lineProfiles ?? {})).toEqual(['EDGE']);
  expect(evaluated.lineProfiles?.EDGE?.contours).toHaveLength(2);
  const mesh = geometry(aliased);
  expect(mesh).toEqual(geometry(direct));
  // Three spans of eight walls, plus two hollow caps.
  expect(mesh.positions.length / 12).toBe(3 * 16 + 2 * 8);
  expect(geometry(`linerule B\n${aliased}`)).toEqual(mesh);
});

it('[GEO-R075] preserves open and curved attributes, shared sweeps and lazy errors', () => {
  const source = `startshape DISPLAY
rule DISPLAY { BAR {} BAR {x 3} }
rule BAR shared { MOVETO {} LINETO(WALL) {z 1} }
rule WALL = profile(EDGE)
`;
  const built = compileGeometry(source + ribbon);
  expect(built.ok).toBe(true);
  expect(built).toEqual(compileGeometry(source.replace('LINETO(WALL)', 'LINETO(EDGE)') + ribbon));
  expect(stream(source + ribbon).lineProfiles?.EDGE).toMatchObject({ closed: false, cap: false });
  const curve = 'rule EDGE {VERTEX {} BEZIERTO(0,1,1,1,1,0,6)}';
  const sweep = 'startshape S\nrule S { ALINETO(profile(EDGE)) {z 1} }\n';
  expect(geometry(sweep + curve)).toEqual(geometry(sweep.replace('profile(EDGE)', 'EDGE') + curve));
  const invalid = 'rule BAD = profile(OPEN)\nrule OPEN {VERTEX {} VERTEX {x 1} CAP}';
  expect(geometryError(`startshape S\nrule S {LINETO(BAD) {z 1}}\n${invalid}`)).toBe('GEO-E005');
  expect(geometryError(`startshape S\nrule S {BALL {}}\n${invalid}`)).toBeUndefined();
  expect(geometryError('startshape S\nrule S {LINETO(profile(MISSING)) {z 1}}')).toBe('EVAL-E009');
});

it('[GEO-R075] uses a single seeded profile pass even when several names select the rule group', () => {
  const sources = `startshape S
rule S { MOVETO {} LINETO(LEFT) {z 1} LINETO(RIGHT) {z 1} }
${ribbon}
rule EDGE { VERTEX {y -1} VERTEX {y 1} }`;
  const measure = (source: string) => {
    const rng = createMulberry32();
    let draws = 0;
    const result = evaluate(lowerOk(source).document.scene, {
      seed: 72,
      t: 0,
      rng: {
        reset: rng.reset,
        next: () => {
          draws++;
          return rng.next();
        },
      },
    });
    if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
    return { draws, profiles: result.stream.lineProfiles };
  };
  const names = 'rule LEFT = profile(EDGE)\nrule RIGHT = profile(LEFT)\n';
  expect(measure(names + sources)).toEqual(
    measure(sources.replace('LEFT', 'EDGE').replace('RIGHT', 'EDGE')),
  );
});

it('[GEO-R075] retains bevels and rejects capped shared sweeps missing their path boundary', () => {
  const direct = `startshape S
rule S { MOVETO {} LINETO(EDGE) {z 1} }
rule EDGE { VERTEX {x -1 y -1} VERTEX {x 1 y -1} VERTEX {x 1 y 1} VERTEX {x -1 y 1}
  CLOSE CAP BEVEL {width .1 segments 2} }`;
  const named = `rule SECTION = profile(EDGE)\n${direct.replace('LINETO(EDGE)', 'LINETO(SECTION)')}`;
  expect(geometry(named)).toEqual(geometry(direct));
  const shared = `startshape S
rule S { BAR {} }
rule BAR shared { MOVETO {} LINETO(SECTION) {z 1} NEWLINE {} }
rule SECTION = profile(EDGE)
rule EDGE { 4*{rz 90} VERTEX {x .1} CLOSE CAP }`;
  expect(compileGeometry(shared).ok).toBe(true);
  expect(compileGeometry(shared.replace('NEWLINE {}', '')).diagnostics[0]?.code).toBe('IR-E006');
});
