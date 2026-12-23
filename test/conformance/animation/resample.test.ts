import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate, evaluateForAnimation } from '../../../src/evaluator/index.js';
import { createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { fakeBackend } from '../api/helpers.js';
import { error, ok, vertexPositions } from '../evaluator/helpers.js';
import { expectReference, posed, reference, scene } from './retained-helpers.js';

const route = 'rule PATH {FRAME {} FRAME {x 1} FRAME {x 3} FRAME {x 6}}';
const square =
  'rule PATH fps 2 cyclic {FRAME {} FRAME {x 1} FRAME {y 1} FRAME {x -1} FRAME {y -1}}';
const header = 'startshape S\nfps 1\nduration 8\n';
function model(clause: string, rules = route) {
  return `${header}rule S ${clause} {VERTEX {}}\n${rules}`;
}
function run(text: string, t = 0) {
  return evaluate(scene(text), { seed: 0, t, rng: createMulberry32() });
}
function positions(clause: string, rules = route, t = 0) {
  return vertexPositions(ok(run(model(clause, rules), t)));
}

it('[ANIM-R075] parses contextual arguments and binds spans through v1 JSON', () => {
  const clause = '* ~position(resample(PATH, $N)) : connect(G, 2)';
  const text = `param int N = 5 [1, 8]\n${model(clause)}`;
  const parsed = parse(text);
  if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
  const item = parsed.ast.statements.find((r) => r.kind === 'rule')?.iterators[0];
  if (!item) throw Error('missing clause');
  expect(text.slice(item.span.start, item.span.end)).toBe(clause);
  expect(item).toMatchObject({
    name: 'PATH',
    component: 'position',
    inverse: true,
    intervals: { kind: 'paramref', name: 'N' },
  });
  const arg = item.intervals;
  if (!arg) throw Error('missing interval count');
  expect(text.slice(arg.span.start, arg.span.end)).toBe('$N');
  const lowered = lowerProgram(parsed.ast, text, { params: { N: 3 } });
  if (!lowered.ok) throw Error(JSON.stringify(lowered.diagnostics));
  const json = serializeDocument(lowered.document);
  expect(parseDocument(json).value).toEqual(lowered.document);
  expect(lowered.document.scene.rules[0]?.iterators[0]).toEqual({
    mode: 'iterate',
    name: 'PATH',
    component: 'position',
    inverse: true,
    intervals: 3,
    connections: [{ name: 'G', radius: 2 }],
  });
  for (const bad of [
    { name: '' },
    ...['3', 1.5, 0, null, -1, 1e20].map((intervals) => ({ intervals })),
  ]) {
    const value = JSON.parse(json);
    Object.assign(value.scene.rules[0].iterators[0], bad);
    expect(parseDocument(JSON.stringify(value)).diagnostics[0]?.code).toBe('IR-E002');
  }
  expect(positions('* resample', 'rule resample {FRAME {x 4}}')).toEqual([[4, 0, 0]]);
});

it('[ANIM-R075] diagnoses invalid counts, parameter types and malformed operands', () => {
  for (const arg of ['0', '-.5', '2.1', '9007199254740992']) {
    expect(parse(model(`* resample(PATH,${arg})`)).diagnostics[0]).toMatchObject({
      code: 'LANG-E013',
      span: { line: 4 },
    });
  }
  for (const args of ['', 'PATH', 'PATH,', 'PATH,2,3', 'resample(PATH,1),2', 'position(PATH), 2']) {
    expect(parse(model(`: resample(${args})`)).diagnostics[0]?.code).toBe('LANG-E014');
  }
  for (const [decl, code] of [
    ['param float N = 1.5', 'LANG-E013'],
    ['param bool N = true', 'PARAM-E002'],
    ['', 'PARAM-E003'],
  ]) {
    const text = `${decl}\n${model('* resample(PATH,$N)')}`;
    const parsed = parse(text);
    if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
    expect(lowerProgram(parsed.ast, text).diagnostics[0]?.code).toBe(code);
  }
});

it('[ANIM-R076] divides uneven paths into intervals by 3D length in local space', () => {
  expect(positions('* resample(PATH,5)')).toEqual([0, 2, 4, 6, 8, 10].map((x) => [x, 0, 0]));
  const corner = 'rule PATH {FRAME {} FRAME {z 3} FRAME {x 4}}';
  expect(positions('* resample(PATH,2)', corner)).toEqual([
    [0, 0, 0],
    [0.5, 0, 3],
    [4, 0, 3],
  ]);
  expect(positions('* resample(PATH,1)', corner)).toEqual([
    [0, 0, 0],
    [4, 0, 3],
  ]);
  expect(
    vertexPositions(
      ok(
        run(`${header}rule S {MARKS {x 1 s 2}}
rule MARKS * resample(PATH,2) {VERTEX {}}
${route}`),
      ),
    ),
  ).toEqual([
    [1, 0, 0],
    [11, 0, 0],
    [21, 0, 0],
  ]);
});

it('[ANIM-R076] interpolates scale, attributes and shortest-arc orientation', () => {
  const text = model(
    '* resample(PATH,2)',
    'rule PATH {FRAME {} FRAME {x 4 rz 270 s 3 R 2 G 4 B 6 A 8 u 8 v 6 H 4 L 2}}',
  );
  const mid = ok(run(text)).commands[1];
  if (mid?.kind !== 'vertex') throw Error('missing middle');
  expect(mid.frame).toMatchObject({
    position: [2, 0, 0],
    scale: 2,
    color: [1, 2, 3, 4],
    weight: [4, 3, 2, 1],
  });
  expect(mid.frame.orientation[2]).toBeCloseTo(-Math.sin(Math.PI / 8), 12);
  expect(mid.frame.orientation[3]).toBeCloseTo(Math.cos(Math.PI / 8), 12);
});

it('[ANIM-R076] handles empty and stationary tracks and chooses the arrival pose at interior ties', () => {
  expect(positions('* resample(PATH,4)', 'rule PATH {}')).toEqual([]);
  expect(positions('* resample(PATH,4)', 'rule PATH {FRAME {x 3}}')).toEqual([[3, 0, 0]]);
  const colors = (rule: string) =>
    ok(run(model('* resample(PATH,4)', rule))).commands.map(
      (c) => c.kind === 'vertex' && c.frame.color[0],
    );
  expect(colors('rule PATH {FRAME {R 1} FRAME {R 2}}')).toEqual([1]);
  expect(
    colors(
      'rule PATH {FRAME {} FRAME {R 2} FRAME {x 2 R 2} FRAME {R 4} FRAME {x 2 R 2} FRAME {R 2}}',
    ),
  ).toEqual([0, 3, 4, 9, 12]);
});

it('[ANIM-R077] uses geometric closure for sites and preserves the original keys and closing interval', () => {
  const sites = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
  ];
  expect(positions('* PATH', square)).toEqual([...sites, [0, 0, 0]]);
  expect(positions('* resample(PATH,4)', square)).toEqual(sites);
  expect(positions('* resample(PATH,4)', square.replace('cyclic', ''))).toEqual(sites);
  expect(positions('* resample(PATH,4)', route.replace('PATH', 'PATH cyclic'))).toHaveLength(5);
  expect(positions(': resample(PATH,4)', square, 1.75)).toEqual([[0, 0.5, 0]]);
  expect(positions(': resample(PATH,4)', square, 2)).toEqual([[0, 0, 0]]);
  const circle = 'rule K {FRAME {}} rule PATH cyclic {72*[rz 5] K {x 2}}';
  expect(positions('* resample(PATH,12)', circle)).toHaveLength(12);
});

it('[ANIM-R077] forwards closed tracks, honors fps and leaves missing paired indices empty', () => {
  const rules = `${square}
rule ALIAS * resample(PATH,4) {FRAME {}}
rule SLOW * resample(PATH,4) fps 1 {FRAME {}}
rule ROW {FRAME {} FRAME {} FRAME {} FRAME {} FRAME {}}`;
  expect(positions('* ALIAS', rules)).toHaveLength(4);
  expect(positions(': ALIAS', rules, 1.75)).toEqual([[0, 0.5, 0]]);
  expect(positions(': SLOW', rules, 3.5)).toEqual([[0, 0.5, 0]]);
  const offset = rules.replace('PATH fps 2 cyclic {FRAME {}', 'PATH fps 2 cyclic {FRAME {x 4}');
  for (const operand of ['ALIAS', 'resample(PATH,4)']) {
    expect(positions(`* ROW : ${operand}`, offset).at(-1)).toEqual([0, 0, 0]);
  }
  expect(
    positions('* BAKED', `${rules}\nrule BAKED * resample(PATH,4) {FRAME {z 2}}`),
  ).toHaveLength(4);
});

it('[ANIM-R078] measures before selection and inversion, then solves suffix connections', () => {
  expect(positions('* ~position(resample(PATH,2))')).toEqual([
    [0, 0, 0],
    [-5, 0, 0],
    [-10, 0, 0],
  ]);
  expect(positions('* rotation(resample(PATH,2))')).toHaveLength(3);
  const rules = `${route}\nrule GUIDE {FRAME {} FRAME {x 4}}
rule SOLVED * PATH : connect(GUIDE) {FRAME {}}`;
  expect(positions('* resample(SOLVED,2)', rules)).toEqual([
    [0, 0, 0],
    [2, 0, 0],
    [4, 0, 0],
  ]);
  expect(positions('* resample(PATH,2) : connect(GUIDE)', rules)).toEqual([
    [0, 0, 0],
    [4, 0, 0],
    [4, 0, 0],
  ]);
});

it('[ANIM-R078] shares only matching keys per pass across independent consumers', () => {
  const definition = scene(`${header}rule S {P {} Q {} OTHER {}}
rule P : resample(PATH,2) : connect(G) {}
rule Q : position(resample(PATH,2)) : connect(G) {}
rule OTHER : resample(PATH,3) : connect(G) {}
rule G {FRAME {} FRAME {x 5}}
${route}`);
  const keys = () => {
    const { recording, result } = evaluateForAnimation(definition, {
      seed: 0,
      t: 0,
      rng: createMulberry32(),
    });
    expect(result.ok).toBe(true);
    return [...recording.liveConnections].map((track) => track.frames);
  };
  const tracks = keys();
  expect(tracks.map((f) => f.length)).toEqual([3, 3, 4]);
  expect(tracks[0]).toBe(tracks[1]);
  expect(tracks[0]).not.toBe(keys()[0]);
});

it('[ANIM-R078] bounds allocations and surfaces missing, cyclic and nonfinite sources', () => {
  expect(error(run(`maxiter 4\n${model('* resample(PATH,4)')}`)).code).toBe('EVAL-E011');
  expect(error(run(`maxiter 2000000\n${model('* resample(PATH,1000000)')}`)).code).toBe(
    'EVAL-E011',
  );
  expect(error(run(model('* resample(MISSING,2)'))).code).toBe('EVAL-E006');
  expect(
    error(run(model('* resample(PATH,2)', 'rule PATH * resample(PATH,2) {FRAME {}}'))).code,
  ).toBe('EVAL-E003');
  expect(
    error(
      run(
        model(
          '* resample(PATH,2)',
          'rule PATH {FRAME {x 1e308} FRAME {x -1e308} FRAME {x -1e308}}',
        ),
      ),
    ).code,
  ).toBe('EVAL-E008');
});

it('[ANIM-R079] keeps live links on resampled drivers during retained reverse seeks', () => {
  const text = `${header}rule S {MARK {} sample(MARK,reverse 2) {y 2}}
rule MARK : LINK {VERTEX {} VERTEX {x .1} VERTEX {y .1}}
rule LINK * resample(PATH,2) : connect(G,1) {FRAME {}}
rule PATH {FRAME {x -.8} FRAME {x .2} FRAME {x 1.4}}
rule G {FRAME {y -2} FRAME {y 4}}`;
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(text)).toMatchObject({ ok: true });
  for (const t of [0.5, 2, 0.75, 0, 0.5]) {
    view.seek(t);
    const mesh = backend.state.uploads[0];
    const frame = backend.state.renders.at(-1);
    if (!mesh || !frame) throw Error('missing render');
    expectReference(posed(mesh, frame), reference(text, t));
    const y = vertexPositions(ok(run(text, t)))[0]?.[1];
    expect(y).toBeCloseTo(-Math.sqrt(1 - (0.8 * (t - 1)) ** 2), 10);
  }
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R076] keeps the arriving key when division rounds an exact distance upward', () => {
  const text = model(
    '* resample(PATH,25)',
    'rule PATH {FRAME {} FRAME {x 7 R .2} FRAME {R .5} FRAME {x 18}}',
  );
  const atPause = ok(run(text)).commands[7];
  expect(atPause).toMatchObject({ frame: { position: [7, 0, 0], color: [0.2, 0, 0, 0] } });
});

it('[ANIM-R077] keeps the closing segment for a connected guide and a second resampling', () => {
  const text = `${square}
rule SITES * resample(PATH,4) {FRAME {}}
rule LINK * SITES : connect(PATH) {FRAME {}}
rule DRIVER {FRAME {x -.1 y .5}}`;
  expect(positions('* LINK', text)).toHaveLength(4);
  expect(positions('* DRIVER : connect(LINK)', text)).toEqual([[0, 0.5, 0]]);
  expect(positions('* resample(LINK,8)', text).at(-1)).toEqual([0, 0.5, 0]);
});

it('[ANIM-R079] keeps a closed cycle and repeated reverse seeks independent of the source timing', () => {
  const text = `${header}rule S {MARK {} sample(MARK,reverse 1) {x 2}}
rule MARK : SITES {VERTEX {} VERTEX {x .1} VERTEX {y .1}}
rule SITES * resample(PATH,8) fps 4 {FRAME {}}
${square}`;
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(text)).toMatchObject({ ok: true });
  for (const t of [1.875, 2, 0, 0.25, 3.875]) {
    view.seek(t);
    const mesh = backend.state.uploads[0];
    const frame = backend.state.renders.at(-1);
    if (!mesh || !frame) throw Error('missing render');
    expectReference(posed(mesh, frame), reference(text, t));
  }
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});
