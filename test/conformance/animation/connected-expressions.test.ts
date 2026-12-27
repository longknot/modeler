import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { fakeBackend } from '../api/helpers.js';
import { error, ok, vertexPositions } from '../evaluator/helpers.js';
import { lowerFail, lowerOk, parseOk } from '../params/helpers.js';
import { expectReference, posed, reference, scene } from './retained-helpers.js';

const tracks = `rule T fps 1 {FRAME {x -1} FRAME {x 2}}
rule G {FRAME {} FRAME {y 3}}`;
function run(source: string, t = 0) {
  return evaluate(scene(source), { seed: 0, t, rng: createMulberry32() });
}
function points(expr: string, clause = '* LINK', t = 0, rules = tracks) {
  return vertexPositions(
    ok(
      run(
        `startshape S
rule LINK = ${expr}
rule S ${clause} { VERTEX {} }
${rules}`,
        t,
      ),
    ),
  );
}

it('[LANG-R040] preserves nested operands, parameter spans and contextual names', () => {
  const text = 'rule B = ~rotation(connect(position(resample(T,4)), resample(G,$N), $R))';
  const expr = parseOk(text).statements[0];
  if (expr?.kind !== 'trackExpression') throw Error('missing expression');
  expect(expr).toMatchObject({
    track: 'T',
    component: 'position',
    intervals: { value: 4 },
    links: [
      {
        guide: { track: 'G', intervals: { name: 'N' } },
        radius: { name: 'R' },
        component: 'rotation',
        inverse: true,
      },
    ],
  });
  const link = expr.links?.[0];
  if (!link?.radius) throw Error('missing link');
  expect(text.slice(link.span.start, link.span.end)).toBe(
    'connect(position(resample(T,4)), resample(G,$N), $R)',
  );
  expect(text.slice(link.radius.span.start, link.radius.span.end)).toBe('$R');
  expect(text.slice(link.guide.trackSpan.start, link.guide.trackSpan.end)).toBe('G');
  expect(parseOk('rule B = connect').statements[0]).toMatchObject({ track: 'connect' });
  expect(points('~position(T)')).toEqual([
    [1, 0, 0],
    [-1, 0, 0],
  ]);
  expect(points('position(resample(T,4))')).toHaveLength(5);
});

it('[LANG-R040] rejects malformed calls and excessive nesting without throwing', () => {
  for (const rhs of [
    'connect()',
    'connect(T)',
    'connect(T, G,)',
    'connect(T,G,1,2)',
    'connect(T,\nG)',
    'connect(~,G)',
    'rotation(position(T))',
    'resample(~T,2)',
    'connect(T,missing(G))',
  ]) {
    expect(parse(`rule A = ${rhs}`).diagnostics[0]?.code, rhs).toBe('LANG-E014');
  }
  expect(parse('rule A = connect(T,G,-2)').diagnostics[0]?.code).toBe('LANG-E013');
  const nested = (n: number) => `rule A = ${'connect(T,'.repeat(n)}G${')'.repeat(n)}`;
  expect(parse(nested(64)).ok).toBe(true);
  expect(parse(nested(10000)).diagnostics[0]?.code).toBe('LANG-E005');
});

it('[LANG-R041] checks both branches, stages and bounds through forward references', () => {
  for (const bad of [
    'rule A = connect(T,B)\nrule B = A',
    'rule A = connect(T,connect(G,A))',
    'rule A = connect(MISSING,G)',
    'rule A = connect(T,~UNKNOWN)',
    'rule A = ~T\nrule B = connect(position(A),G)',
    'rule A = position(G)\nrule B = connect(T,rotation(A))',
  ])
    expect(lowerFail(`${tracks}\n${bad}`).code, bad).toBe('LANG-E016');
  const chain = (n: number) =>
    [
      'rule X0 = T',
      ...Array.from({ length: n }, (_, i) => `rule X${i + 1} = connect(G,X${i})`),
      tracks,
    ].join('\n');
  expect(lowerOk(chain(64)).ok).toBe(true);
  expect(lowerFail(chain(65)).code).toBe('LANG-E016');
  for (const [decl, code] of [
    ['param float R = -1', 'LANG-E013'],
    ['param live float R = 1 [0,2]', 'PARAM-E005'],
    ['', 'PARAM-E003'],
  ]) {
    expect(lowerFail(`${decl}\n${tracks}\nrule B = connect(T,G,$R)`).code).toBe(code);
  }
  expect(
    lowerFail('import "part" as Kit', {
      resolver: { resolve: () => `${tracks}\nrule A = connect(T,MISSING)` },
    }),
  ).toMatchObject({
    sourceId: 1,
    span: { line: 3, column: 20 },
    code: 'LANG-E016',
    message: expect.stringContaining('Kit.MISSING'),
  });
});

it('[LANG-R041] binds independent driver, guide, count and radius in each module', () => {
  const source =
    'import "a" as A\nimport "b" as B\nstartshape S\nrule S { LEFT {} RIGHT {} }\nrule LEFT : A.STROKE {VERTEX {}}\nrule RIGHT : B.STROKE {VERTEX {}}';
  const part = `param float R = 1 [1,3]
param int N = 2 [1,8]
rule STROKE = connect(T,position(resample(G,$N)),$R)
${tracks}`;
  const resolver = {
    resolve: () => part,
    resolveParams: (key: string) => (key === 'a' ? { R: 2, N: 4 } : { R: 3, N: 6 }),
  };
  const { document } = lowerOk(source, { resolver });
  const helpers = document.scene.rules.filter((r) => r.name.startsWith('@'));
  expect(helpers.map((r) => r.iterators[0])).toMatchObject([
    { name: 'A.T', connections: [{ name: 'A.G', component: 'position', intervals: 4, radius: 2 }] },
    { name: 'B.T', connections: [{ name: 'B.G', component: 'position', intervals: 6, radius: 3 }] },
  ]);
  expect(helpers.map((r) => r.source?.sourceId)).toEqual([1, 2]);
  const result = evaluate(document.scene, { seed: 1, t: 0.5, rng: createMulberry32() });
  expect(vertexPositions(ok(result))).toEqual([
    [0, 2, 0],
    [0, 3, 0],
  ]);
});

it('[IR-R044] shares one live helper, validates guide fields and round trips v1', () => {
  const text = `rule A = connect(T,~position(resample(G,3)),0)
rule FIRST * A {} rule SECOND : A {}
${tracks}`;
  const doc = lowerOk(text).document;
  const helper = doc.scene.rules.at(-1);
  expect(helper?.name).toMatch(/^@/);
  expect(doc.scene.rules).toHaveLength(5);
  for (const r of doc.scene.rules.slice(0, 2)) expect(r.iterators[0]?.name).toBe(helper?.name);
  expect(helper?.iterators[0]?.connections).toEqual([
    { name: 'G', intervals: 3, component: 'position', inverse: true, radius: 0 },
  ]);
  const json = serializeDocument(doc);
  expect(parseDocument(json).value).toEqual(doc);
  expect(serializeDocument(lowerOk(text).document)).toBe(json);
  for (const bad of [{ intervals: 0 }, { inverse: 1 }, { component: 'normal' }]) {
    const value = JSON.parse(json);
    Object.assign(value.scene.rules.at(-1).iterators[0].connections[0], bad);
    expect(parseDocument(JSON.stringify(value)).diagnostics[0]?.code).toBe('IR-E002');
  }
});

it('[IR-R044] adds no random selections compared with an inline connection', () => {
  const measure = (source: string) => {
    const rng = createMulberry32();
    let draws = 0;
    const commands = ok(
      evaluate(scene(source), {
        seed: 3,
        t: 0,
        rng: {
          reset: rng.reset,
          next: () => {
            draws++;
            return rng.next();
          },
        },
      }),
    ).commands;
    return { draws, commands };
  };
  const base = `startshape S\n${tracks}\nrule T {FRAME {x .5}}\n`;
  expect(measure(`${base}rule P = connect(T,G,2)\nrule S * P {VERTEX {}}`)).toEqual(
    measure(`${base}rule S * T : connect(G,2) {VERTEX {}}`),
  );
});

it('[ANIM-R084] projects or solves at the driver time, then applies outer operations', () => {
  expect(points('connect(T,G)', ': LINK', 0.5)).toEqual([[0, 0, 0]]);
  expect(points('connect(T,G,2)', ': LINK', 0.5)).toEqual([[0, 2, 0]]);
  expect(points('connect(T,G,2)', '* T : LINK')).toHaveLength(2);
  expect(points('connect(T,G,2)', '* LINK')[0]?.[1]).toBeCloseTo(Math.sqrt(3));
  expect(points('connect(T,~position(G),2)', ': LINK', 0.5)).toEqual([[0, -2, 0]]);
  expect(points('~position(connect(T,G,2))', ': LINK', 0.5)).toEqual([[0, -2, 0]]);
  expect(points('connect(connect(T,G,2),G)', ': LINK', 0.5)).toEqual([[0, 2, 0]]);
  expect(points('connect(~T,connect(G,G),2)', ': LINK', 0.5)).toEqual([[0, 2, 0]]);
  expect(points('resample(connect(T,G,2),4)', ': LINK', 0.5)[0]?.[1]).toBeCloseTo(Math.sqrt(3));
  expect(
    error(run(`startshape S\nrule P = connect(T,G,0)\nrule S * P {VERTEX {}}\n${tracks}`)).code,
  ).toBe('ANIM-E008');
});

it('[ANIM-R084] keeps the closing edge on a resampled guide and allows a binding as a suffix guide', () => {
  const loop =
    'rule T {FRAME {x -.1 y .5}} rule G {FRAME {} FRAME {x 1} FRAME {y 1} FRAME {x -1} FRAME {y -1}}';
  expect(points('connect(T,resample(G,4))', '* LINK', 0, loop)).toEqual([[0, 0.5, 0]]);
  expect(points('resample(G,4)', '* T : connect(LINK)', 0, loop)).toEqual([[0, 0.5, 0]]);
  expect(points('G', '* T : connect(LINK)', 0, loop)).toEqual([[0, 0.5, 0]]);
});

it('[ANIM-R085] retains live distances and projected angles across fractional and reverse seeks', () => {
  for (const [guide, operation] of [
    ['G,2', 'position'],
    ['TILT', 'rotation'],
  ]) {
    const header = `startshape S\nduration 2\n${tracks}\nrule TILT {FRAME {x -1 rz -30} FRAME {x 2 rz 60}}\n`;
    const body = '{VERTEX {x 1} VERTEX {x 1.1} VERTEX {x 1 y .1}}';
    const named = `${header}rule VALUE = ${operation}(connect(T,${guide}))\nrule S : VALUE ${body}`;
    const original = `${header}rule SOLVED * T : connect(${guide}) {FRAME {}}\nrule S : ${operation}(SOLVED) ${body}`;
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(named)).toEqual({ ok: true, diagnostics: [] });
    for (const t of [0.5, 1, 0, 0.25, 0.75, 0.5]) {
      view.seek(t);
      const mesh = backend.state.uploads[0];
      const frame = backend.state.renders.at(-1);
      if (!mesh || !frame) throw Error('missing render');
      expectReference(posed(mesh, frame), reference(original, t));
    }
    expect(backend.state.uploads).toHaveLength(1);
    view.dispose();
  }
});

it('[ANIM-R084] applies driver modifiers before the solve, then starts a fresh stage', () => {
  const rules = 'rule T {FRAME {x 1} FRAME {x 1}} rule G {FRAME {x -3} FRAME {x 6}}';
  expect(points('position(connect(~position(resample(T,2)),G))', '* LINK', 0, rules)).toEqual([
    [-1, 0, 0],
    [-1.5, 0, 0],
    [-2, 0, 0],
  ]);
  const named = `startshape S
rule S * RESULT {VERTEX {}}
rule RESULT = position(connect(REVERSED,GUIDE))
rule GUIDE = position(G)
rule REVERSED = ~position(resample(T,2))
${rules}`;
  expect(vertexPositions(ok(run(named)))).toEqual(
    points('position(connect(~position(resample(T,2)),G))', '* LINK', 0, rules),
  );
});

it('[ANIM-R084] leaves unused expressions lazy and follows a derived guide in a standard suffix', () => {
  const text = `startshape S
rule UNUSED = connect(T,G,0)
rule NEGATIVE = ~position(G)
rule S : T : connect(NEGATIVE,2) {VERTEX {}}
${tracks}`;
  expect(vertexPositions(ok(run(text, 0.5)))).toEqual([[0, -2, 0]]);
});
