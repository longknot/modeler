import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { fakeBackend } from '../api/helpers.js';
import { error, ok, vertexPositions } from '../evaluator/helpers.js';
import { expectReference, posed, reference, scene } from './retained-helpers.js';

function run(source: string, t = 0) {
  return evaluate(scene(source), { seed: 0, t, rng: createMulberry32() });
}
function model(clauses: string, tracks: string) {
  return `startshape S\nrule S ${clauses} { VERTEX {} }\n${tracks}`;
}
const guides = `rule A fps 1 spline {FRAME(0){x -1} FRAME(1){x 1}}
rule B fps 1 spline {FRAME(0){} FRAME(1){y 3}}
rule LINK * A : connect(B, 2) { FRAME {} }`;
function points(clauses: string, tracks = guides, t = 0) {
  return vertexPositions(ok(run(model(clauses, tracks), t)));
}

it('[ANIM-R059] parses linked suffixes, parameters, spans and strict v1 JSON', () => {
  const source = model(
    '* A : connect(B, $len) : connect(B, 0)',
    `${guides}\nparam float len = 2 [0,5]`,
  );
  const ast = parse(source);
  if (!ast.ok) throw Error(JSON.stringify(ast.diagnostics));
  expect(ast.ast.statements[1]).toMatchObject({
    iterators: [
      {
        name: 'A',
        connections: [
          { name: 'B', radius: 'len', span: { line: 2, column: 12 } },
          { name: 'B', radius: 0 },
        ],
      },
    ],
  });
  const doc = { irVersion: 1 as const, scene: scene(source) };
  const json = serializeDocument(doc);
  expect(parseDocument(json).value).toEqual(doc);
  const it = doc.scene.rules[0]?.iterators[0];
  expect(it).toMatchObject({
    connections: [
      { name: 'B', radius: 2 },
      { name: 'B', radius: 0 },
    ],
  });
  for (const bad of [
    [],
    false,
    [{}],
    [{ name: '', radius: 0 }],
    [{ name: 'B', radius: -1 }],
    [{ name: 'B', radius: '2' }],
  ]) {
    const obj = JSON.parse(json);
    obj.scene.rules[0].iterators[0].connections = bad;
    expect(parseDocument(JSON.stringify(obj)).diagnostics[0]?.code).toBe('IR-E002');
  }
  expect(parse('rule S : connect {}').ok).toBe(true);
  for (const bad of [
    ': connect(B,2)',
    '* A * connect(B,2)',
    ': A : ~connect(B,1)',
    ': A : connect(B 2)',
    ': A : connect(B,)',
  ])
    expect(parse(`rule S ${bad} {}`).diagnostics[0]?.code).toBe('LANG-E014');
  expect(parse('rule S * A : connect(B,-1) {}').diagnostics[0]?.code).toBe('LANG-E013');
});

it('[ANIM-R060] takes the first root in authored order including repeats, tangencies and endpoints', () => {
  const along = 'rule A {FRAME {}} rule B {FRAME {x -2} FRAME {} FRAME {x 4}}';
  expect(points(': A : connect(B,1)', along)).toEqual([[-1, 0, 0]]);
  expect(points(': A : connect(B,1)', along.replace('x -2', 'x 2').replace('x 4', 'x -4'))).toEqual(
    [[1, 0, 0]],
  );
  expect(points(': A : connect(B,0)', along)).toEqual([[0, 0, 0]]);
  expect(points(': A : connect(B,2)', along)).toEqual([[-2, 0, 0]]);
  expect(points(': A : connect(B,2)', 'rule A {FRAME {}} rule B {FRAME {y 2}}')).toEqual([
    [0, 2, 0],
  ]);
  expect(points(': A : connect(B,2)', 'rule A {FRAME {}} rule B {FRAME {} FRAME {y 2}}')).toEqual([
    [0, 2, 0],
  ]);
  const cmds = ok(
    run(
      model(
        ': A : connect(B,1)',
        'rule A {FRAME {y 1 s 4}} rule B fps 1 spline {FRAME(0){z -2} FRAME(1){z 2 rz 90 s 3 R 1}}',
      ),
    ),
  ).commands;
  const v = cmds[0];
  if (v?.kind !== 'vertex') throw Error('missing');
  expect(v.frame.position).toEqual([0, 0, 0]);
  expect(v.frame.scale).toBeCloseTo(2);
  expect(v.frame.color[0]).toBeCloseTo(0.5);
  expect(v.frame.orientation[2]).toBeCloseTo(Math.sin(Math.PI / 8));
});
it('[ANIM-R061] keeps driver timing through forwarding and indexed use, chaining and caller transforms', () => {
  for (const c of [': LINK', ': A : connect(B,2)'])
    expect(points(c, guides, 0.5)).toEqual([[0, 2, 0]]);
  expect(
    points(': LINK', guides.replace('connect(B, 2) {', 'connect(B, 2) fps 2 {'), 0.25),
  ).toEqual([[0, 2, 0]]);
  expect(points('* LINK')).toEqual([
    [0, Math.sqrt(3), 0],
    [0, Math.sqrt(3), 0],
  ]);
  expect(points(': ~LINK', guides, 0.5)).toEqual([[0, -2, 0]]);
  expect(points(': A : connect(B,2) : connect(B,1)', guides, 0.5)).toEqual([[0, 1, 0]]);
  const extra = `${guides} rule PAIR * A : LINK { FRAME {z 1} }`;
  expect(points('* PAIR', extra)[0]).toEqual([-1, Math.sqrt(3), 1]);
  const local = `startshape S\nrule S { CHILD {x 3 s 2} } rule CHILD : LINK {VERTEX {}}\n${guides}`;
  expect(vertexPositions(ok(run(local, 0.5)))).toEqual([[3, 4, 0]]);
});
it('[ANIM-R062] diagnoses unknown, recursive and unreachable guides, preserving empty drivers', () => {
  for (const [name, code] of [
    ['ABSENT', 'EVAL-E006'],
    ['SELF', 'EVAL-E003'],
    ['EMPTY', 'ANIM-E008'],
    ['FAR', 'ANIM-E008'],
  ]) {
    const result = run(
      model(
        `: A : connect(${name}, 1)`,
        `${guides} rule EMPTY {} rule FAR {FRAME {y 9}} rule SELF * A : connect(SELF,1) {FRAME {}}`,
      ),
    );
    expect(error(result)).toMatchObject({ code, rule: name });
  }
  expect(points('* EMPTY : connect(B,2)', `${guides} rule EMPTY {}`)).toEqual([]);
});
const body = ' {VERTEX {} VERTEX {x .1} VERTEX {y .1}}';
it('[ANIM-R063] solves at retained seek time and replays without another upload', () => {
  for (const clauses of [': LINK', ': A : connect(B,2)']) {
    const source = `startshape S\nduration 1\nrule S ${clauses}${body}\n${guides}`;
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(source)).toEqual({ ok: true, diagnostics: [] });
    for (const t of [0.5, 0.2, 1, 0, 0.5]) {
      view.seek(t);
      const mesh = backend.state.uploads[0];
      const frame = backend.state.renders.at(-1);
      if (!mesh || !frame) throw Error('missing render');
      expectReference(posed(mesh, frame), reference(source, t));
    }
    expect(backend.state.uploads).toHaveLength(1);
    view.dispose();
  }
});
it('[ANIM-R063] reports misses on seek before submission and permits recovery', () => {
  const source = `startshape S\nduration 1\nrule S : LINK ${body}\n${guides.replace('x 1', 'x 4')}`;
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(source).ok).toBe(true);
  const renders = backend.state.renders.length;
  expect(() => view.seek(1)).toThrow(expect.objectContaining({ code: 'ANIM-E008' }));
  expect(backend.state.renders).toHaveLength(renders);
  view.seek(0.2);
  expect(backend.state.renders).toHaveLength(renders + 1);
  view.dispose();
});

it('[ANIM-R059] checks the radius again after semantic parameter binding', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  const source = `param float reach = 2 [-2,3]\nstartshape S\nduration 1\nrule S : A : connect(B,$reach) ${body}\n${guides}`;
  expect(view.compile(source).ok).toBe(true);
  view.setParams({ reach: -1 });
  expect(view.compile(source).diagnostics[0]?.code).toBe('LANG-E013');
  view.dispose();
});
it('[ANIM-R061] keeps a 2.18 link to the sampled crank between driver keys', () => {
  const src = `startshape S
 rule S { PIN {} HEAD {} }
 rule PIN : CRANK { VERTEX {} }
 rule HEAD : PISTON { VERTEX {} }
 rule POSE { FRAME {} }
 rule CRANK fps 16 { /48*[rz 360] POSE {y .56} }
 rule GUIDE fps 1 spline {FRAME(0){y 1.5} FRAME(1){y 3}}
 rule PISTON * CRANK : connect(GUIDE,2.18) {FRAME {}}`;
  const def = scene(src);
  for (let i = 0; i <= 192; i++) {
    const [pin, head] = vertexPositions(
      ok(evaluate(def, { seed: 0, t: i / 64, rng: createMulberry32() })),
    );
    if (!pin || !head) throw Error('missing pins');
    expect(head[0]).toBe(0);
    expect(Math.hypot(...head.map((x, j) => x - (pin[j] ?? 0)))).toBeCloseTo(2.18, 12);
  }
});
it('[ANIM-R061] resolves connected guide keys and inverts the input before solving', () => {
  const tracks = `${guides} rule C { FRAME {y 1} } rule PATH * A : connect(B,2) {FRAME {}} `;
  expect(
    points(': C : connect(PATH,0)', tracks.replace('y 1}', 'y 1.7320508075688772}'))[0]?.[1],
  ).toBeCloseTo(Math.sqrt(3));
  expect(points(': ~C : connect(B,2)', tracks)).toEqual([[0, 1, 0]]);
  expect(points('* A : C : connect(B,2)', tracks)).toEqual([
    [-1, 3, 0],
    [1, 0, 0],
  ]);
});
it('[ANIM-R063] uses guide scale and attribute ranges for retention and inverse checks', () => {
  const view = createModeler({ backend: fakeBackend() });
  const src = `startshape S\nduration 1\nrule S : LINK ${body}\n${guides}`;
  for (const pose of ['y 3 R 1', 'y 3 s 2']) {
    expect(view.compile(src.replace('y 3', pose)).diagnostics[0]?.code).toBe('ANIM-E005');
  }
  expect(error(run(model(': ~LINK', guides.replace('y 3', 'y 3 s -1')))).code).toBe('ANIM-E007');
  view.dispose();
});
it('[ANIM-R060] treats a diagonal tangency as a single contact', () => {
  const [v] = points(
    ': A : connect(B,5)',
    'rule A {FRAME {}} rule B { FRAME {x 1 y 7} FRAME {x 6 y -8} }',
  );
  expect(v?.[0]).toBeCloseTo(4, 12);
  expect(v?.[1]).toBeCloseTo(3, 12);
});
it('[ANIM-R063] preserves live failure checks even for clauses without drawable output', () => {
  const view = createModeler({ backend: fakeBackend() });
  const src = `startshape S
 duration 1
 rule S { BALL {} BODY {} }
 rule BODY : A : connect(B,2) {}
 ${guides.replace('x 1', 'x 4')}`;
  expect(view.compile(src).ok).toBe(true);
  expect(() => view.seek(1)).toThrow(expect.objectContaining({ code: 'ANIM-E008' }));
  view.dispose();
});

it('[ANIM-R064] preserves omitted radius through parsing and SceneDef round trips', () => {
  const source = model(': A : connect(B) : connect(B,0)', guides);
  const parsed = parse(source);
  if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
  const rule = parsed.ast.statements[1];
  if (rule?.kind !== 'rule') throw Error('missing rule');
  const link = rule.iterators[0]?.connections?.[0];
  expect(link).toEqual({ name: 'B', span: expect.objectContaining({ line: 2, column: 12 }) });
  expect(source.slice(link?.span.start, link?.span.end)).toBe(': connect(B)');
  const doc = { irVersion: 1 as const, scene: scene(source) };
  expect(doc.scene.rules[0]?.iterators[0]?.connections).toStrictEqual([
    { name: 'B' },
    { name: 'B', radius: 0 },
  ]);
  const json = serializeDocument(doc);
  expect(parseDocument(json).value).toEqual(doc);
  const obj = JSON.parse(json);
  obj.scene.rules[0].iterators[0].connections[0].radius = null;
  expect(parseDocument(JSON.stringify(obj)).diagnostics[0]?.code).toBe('IR-E002');
  for (const args of ['', 'B,', 'B,,2', 'B,1,2']) {
    expect(parse(`rule S : A : connect(${args}) {}`).diagnostics[0]).toMatchObject({
      code: 'LANG-E014',
      span: { line: 1 },
    });
  }
  expect(points(': A : connect(B)')).toEqual([[0, 0, 0]]);
  expect(error(run(model(': A : connect(B,0)', guides))).code).toBe('ANIM-E008');
});

it('[ANIM-R065] projects onto the closest segment and interpolates its pose in 3D', () => {
  const tracks = `rule A { FRAME {x 3 y 1 z 2} }
rule P { FRAME {} }
rule B { P {x -5} P {x 2} P {x 2 z 8 rz 120 s 5 R 1 u 1} }`;
  const cmd = ok(run(model(': A : connect(B)', tracks))).commands[0];
  if (cmd?.kind !== 'vertex') throw Error('missing vertex');
  expect(cmd.frame.position).toEqual([2, 0, 2]);
  expect(cmd.frame.scale).toBeCloseTo(2);
  expect(cmd.frame.color[0]).toBeCloseTo(0.25);
  expect(cmd.frame.weight[0]).toBeCloseTo(0.25);
  expect(cmd.frame.orientation[2]).toBeCloseTo(Math.sin(Math.PI / 12), 10);
});

it('[ANIM-R065] clamps to open ends and respects traversal ties and stationary guides', () => {
  const project = (poses: string, origin = '') =>
    points(': A : connect(B)', `rule A {FRAME {${origin}}} rule P {FRAME {}} rule B {${poses}}`)[0];
  const u = 'P {x -1} P {x -1 y 2} P {x 1 y 2} P {x 1}';
  expect(project(u)).toEqual([-1, 0, 0]);
  expect(project(u, 'y .5')).toEqual([-1, 0.5, 0]);
  expect(project(u, 'x 4 y -2')).toEqual([1, 0, 0]);
  expect(project('P {z 4}')).toEqual([0, 0, 4]);
  const stationary = 'rule A { FRAME {} } rule P { FRAME {} } rule B {P {x 2 s 2} P {x 2 s 5}}';
  expect(ok(run(model(': A : connect(B)', stationary))).commands[0]).toMatchObject({
    frame: { scale: 2 },
  });
  expect(error(run(model(': A : connect(EMPTY)', `${guides} rule EMPTY {}`)))).toMatchObject({
    code: 'ANIM-E008',
    rule: 'EMPTY',
  });
});

it('[ANIM-R065] keeps the first pose where diagonal and horizontal segments cross', () => {
  for (const [x, y, n] of [
    [1, 1, 1],
    [1, 1, 6],
    [3, 4, 1],
    [1, 5, 1],
  ] as const) {
    const tracks = `rule A { FRAME {} } rule P { FRAME {} }
rule B { P {x ${x} y ${y} s 2} P {x -${n * x} y -${n * y} s 2} P {x 1 s 3} P {x -1 s 3} }`;
    const cmd = ok(run(model(': A : connect(B)', tracks))).commands[0];
    if (cmd?.kind !== 'vertex') throw Error('missing vertex');
    expect(cmd.frame.scale).toBe(2);
    expect(Math.hypot(...cmd.frame.position)).toBeLessThan(1e-14);
  }
});

it('[ANIM-R065] compares projected candidates even when the driver is far above the guide', () => {
  const tracks = 'rule A { FRAME {x .5 y 100000000} } rule B { FRAME {} FRAME {x 1} }';
  expect(points(': A : connect(B)', tracks)).toEqual([[0.5, 0, 0]]);
});

const projection = `rule DRIVE fps 1 spline { FRAME(0) {x -2 y 3} FRAME(1) {x 2 y 3} }
rule AXIS fps 1 spline { FRAME(0) {x -1} FRAME(1) {x 1} }
rule SLIDE * DRIVE : connect(AXIS) { FRAME {} }`;

it('[ANIM-R066] projects after sampling, composes links and replays retained seeks', () => {
  expect(points('* SLIDE', projection)).toEqual([
    [-1, 0, 0],
    [1, 0, 0],
  ]);
  expect(points(': SLIDE', projection, 0.25)).toEqual([[-1, 0, 0]]);
  expect(points(': DRIVE : connect(AXIS) : connect(AXIS,1)', projection, 0.25)).toEqual([
    [0, 0, 0],
  ]);
  const source = `startshape S\nduration 1\nrule S : SLIDE ${body}\n${projection}`;
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(source).ok).toBe(true);
  for (const t of [0.25, 1, 0.625, 0, 0.25]) {
    view.seek(t);
    const mesh = backend.state.uploads[0];
    const frame = backend.state.renders.at(-1);
    if (!mesh || !frame) throw Error('missing render');
    expectReference(posed(mesh, frame), reference(source, t));
  }
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R066] keeps the pendulum pivot fixed and maps circular keys to sine angles', () => {
  const source = `startshape S
rule POSE {FRAME {}}
rule DRIVER fps 16 {32*[rz -11.25] POSE {y 1}}
rule AXIS {POSE {x -1} POSE {x 1}}
rule GUIDE {POSE {x -1 rz -15} POSE {x 1 rz 15}}
rule SLIDE * DRIVER : connect(AXIS) {FRAME {}}
rule SWING * DRIVER : connect(GUIDE) {FRAME {}}
rule S : ~SLIDE : SWING {VERTEX {} VERTEX {y -2}}`;
  for (let i = 0; i <= 32; i++) {
    const [pivot, bob] = vertexPositions(ok(run(source, i / 16)));
    const angle = (Math.sin((Math.PI * i) / 16) * Math.PI) / 12;
    expect(pivot).toEqual([0, 0, 0]);
    expect(bob?.[0]).toBeCloseTo(2 * Math.sin(angle), 10);
    expect(bob?.[1]).toBeCloseTo(-2 * Math.cos(angle), 10);
    expect(bob?.[2]).toBe(0);
  }
});
