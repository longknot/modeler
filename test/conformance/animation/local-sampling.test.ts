import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { fakeBackend } from '../api/helpers.js';
import { error, ok, vertexPositions } from '../evaluator/helpers.js';
import { ManualScheduler, expectReference, posed, reference, scene } from './retained-helpers.js';

function run(text: string, t = 0) {
  return evaluate(scene(text), { seed: 0, t, rng: createMulberry32() });
}
function xs(text: string, t = 0) {
  return vertexPositions(ok(run(text, t))).map((p) => p[0] ?? Number.NaN);
}
const triangle = '{VERTEX {} VERTEX {x .1} VERTEX {y .1}}';
const cycle = 'rule T cyclic { FRAME {} FRAME {x 4} FRAME {x -4} }';
const basic = 'startshape S\nfps 2\nduration 4\n';
it('[ANIM-R071] binds sample arguments, preserves spans, bare names and v1 JSON', () => {
  const text = `${basic}param float D = -.5 [-1,1]
rule S {sample {} sample(P, reverse $D) {y 1}}
rule P : T {VERTEX {}}
rule sample {VERTEX {x 7}}
${cycle}`;
  const parsed = parse(text);
  if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
  const rule = parsed.ast.statements.find((r) => r.kind === 'rule');
  const item = rule?.body.items[1];
  if (item?.kind !== 'command') throw Error('missing command');
  expect(text.slice(item.span.start, item.span.end)).toBe('sample(P, reverse $D) {y 1}');
  expect(item).toMatchObject({
    name: 'P',
    sample: { offset: { kind: 'paramref', name: 'D' }, reverse: true },
  });
  const doc = { irVersion: 1 as const, scene: scene(text) };
  const json = serializeDocument(doc);
  expect(doc.scene.rules[0]?.body.items[1]).toMatchObject({
    name: 'P',
    sample: { offset: -0.5, reverse: true },
  });
  expect(doc.scene.rules.at(-1)).toMatchObject({ cyclic: true });
  expect(parseDocument(json).value).toEqual(doc);
  expect(xs(text)).toEqual([7, 2]);
  for (const sample of [
    null,
    { offset: 1 },
    { offset: 's', reverse: true },
    { offset: 1, reverse: 1 },
  ]) {
    const value = JSON.parse(json);
    value.scene.rules[0].body.items[1].sample = sample;
    expect(parseDocument(JSON.stringify(value)).diagnostics[0]?.code).toBe('IR-E002');
  }
  expect(parseDocument(json.replace('"cyclic":true', '"cyclic":false')).diagnostics[0]?.code).toBe(
    'IR-E002',
  );
});

it('[ANIM-R071] rejects malformed syntax and unbound sampled targets', () => {
  for (const call of [
    'sample(,1)',
    'sample(P 1)',
    'sample(P, reverse)',
    'sample(P,1,2)',
    'sample(P,1',
  ]) {
    expect(parse(`rule S {${call}}`).diagnostics[0]).toMatchObject({
      code: 'LANG-E014',
      span: { line: 1 },
    });
  }
  expect(parse('rule T cyclic cyclic {}').ok).toBe(false);
  for (const name of ['UNKNOWN', 'BALL', 'MESH', 'BEZIERTO', 'MATERIAL']) {
    expect(error(run(`${basic}rule S {sample(${name},1)}`)).code).toBe('EVAL-E006');
  }
});

it('[ANIM-R072] composes scene-frame offsets and reversal with mixed key rates in both traversals', () => {
  for (const mode of ['dfs', 'bfs']) {
    const text = `${basic}evalmode ${mode}
rule S {sample(ARM,reverse 2) {x 10} ARM {x 20} 2*{x 30} sample(P,.5) {}}
rule ARM : U {sample(P,reverse 3) {}}
rule P : T {VERTEX {}}
rule T fps 4 {FRAME {} 8*{x 1} KEY {}}
rule U fps 2 {FRAME {} FRAME {x 10} FRAME {x 10}}
rule KEY {FRAME {}}`;
    // At .25 s the first ARM sees .75, its P sees .75. The second ARM sees .25, its P sees 1.25.
    expect(xs(text, 0.25).sort((a, b) => a - b)).toEqual([28, 30, 32, 62]);
  }
});

it('[ANIM-R072] keeps index pairing, construction roots and continuation independent of caller clocks', () => {
  expect(
    xs(
      `${basic}rule S {sample(P,reverse 3) {}}
rule P * K : T {VERTEX {}}
rule K {3*{} KEY {}}
rule KEY {FRAME {}}
${cycle}`,
    ),
  ).toEqual([0, 4, 0]);
  expect(
    xs(
      `${basic}rule S {sample(P,1) {} P {}}
rule P : K {VERTEX {}}
rule K {sample(Q,.5) {}}
rule Q : T {FRAME {}}
${cycle}`,
    ),
  ).toEqual([2, 2]);
  expect(
    xs(
      `${basic}rule S {sample(P,1) {} \\ P {}}
rule P : T {VERTEX {}}
${cycle}`,
    ),
  ).toEqual([4, 4]);
  expect(
    xs(
      'startshape S\nrule S {sample(P,12)} rule P : T {VERTEX} rule T fps 2 {FRAME {} FRAME {x 2}}',
    ),
  ).toEqual([2]);
});

it('[ANIM-R073] wraps fractional, negative and exact reads over N-1 intervals and leaves ordinary tracks clamped', () => {
  const text = `${basic}rule S {sample(P,-.25) sample(P,2) sample(P,reverse 0) Q {} REST {}}
rule P : T {VERTEX}
rule Q : C {VERTEX}
rule REST : EMPTY : ONE {VERTEX}
rule ONE cyclic {FRAME {x 9}}
rule EMPTY cyclic {}
rule C {FRAME {} FRAME {x 7}}
rule T cyclic spline {FRAME(0) {} FRAME(.5) {x 4} FRAME(1) {x 6}}`;
  expect(xs(text)).toEqual([5.5, 0, 0, 0, 9]);
  expect(xs(text, 1.25)).toEqual([1, 2, 5, 7, 9]);
});

const linked = `${basic}rule S {sample(P,reverse .5) {x 2} P {} sample(P,1) {}}
rule P : position(LINK) ${triangle}
rule LINK * T : connect(G) {FRAME {}}
rule G {FRAME {} FRAME {x 1}}
${cycle}`;
it('[ANIM-R073] wraps connected drivers before solving, including forwarded and selected bindings', () => {
  expect(xs(linked, 0.0625).filter((_, i) => i % 3 === 0)).toEqual([3, 0.5, 1]);
  expect(xs(linked, 1.0625).filter((_, i) => i % 3 === 0)).toEqual([3, 0.5, 1]);
});

it('[ANIM-R074] retains clock-specific linked poses on seek and playback with a single upload', () => {
  const backend = fakeBackend();
  const scheduler = new ManualScheduler();
  const view = createModeler({ backend, scheduler });
  expect(view.compile(linked)).toMatchObject({ ok: true });
  const check = (t: number) => {
    const mesh = backend.state.uploads[0];
    const frame = backend.state.renders.at(-1);
    if (!mesh || !frame) throw Error('missing render');
    expectReference(posed(mesh, frame), reference(linked, t));
  };
  for (const t of [0, 0.125, 1.0625, 3.98, 0.5, 0]) {
    view.seek(t);
    check(t);
  }
  view.play();
  scheduler.advance(250);
  check(0.25);
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R074] checks offset-only link misses on an empty body and recovers after failure', () => {
  const text = `${basic}rule S {P {} sample(P,.25) {} ARM {}}
rule ARM : T ${triangle}
rule P : T : connect(G, 1) {}
rule T {FRAME {} FRAME {x 2}}
rule G {FRAME {y -2} FRAME {y 4}}`;
  const view = createModeler({ backend: fakeBackend() });
  expect(view.compile(text)).toMatchObject({ ok: true });
  expect(() => view.seek(0.2)).toThrow(expect.objectContaining({ code: 'ANIM-E008' }));
  expect(() => view.seek(0)).not.toThrow();
  view.dispose();
});

it('[ANIM-R073] keeps freshly collected tracks clamped unless marked and checks overflow', () => {
  const text = `${basic}rule S : COPY : ~position(LOOP) {VERTEX}
rule COPY * T {FRAME {}}
rule LOOP * T cyclic {FRAME {}}
${cycle}`;
  expect(xs(text, 1.25)).toEqual([-2]);
  expect(error(run(`${basic}rule S : T {VERTEX} ${cycle}`, Number.MAX_VALUE)).code).toBe(
    'EVAL-E008',
  );
});

it('[ANIM-R074] samples cyclic camera motion and guards look-at proofs across wraps', () => {
  const text = `${basic}camerarule CAM
rule S ${triangle}
rule CAM cyclic {FRAME {z -4} FRAME {x 2} FRAME {x -2}}
rule TARGET {FRAME {}}`;
  const view = createModeler({ backend: fakeBackend() });
  expect(view.compile(text)).toMatchObject({ ok: true });
  expect(ok(run(text, 1.25)).camera).toEqual(ok(run(text, 0.25)).camera);
  expect(view.compile(`${text}\ncameratarget TARGET`)).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'ANIM-E005' }],
  });
  view.dispose();
});

it('[ANIM-R074] samples explicit dynamic geometry without applying the local clock twice', () => {
  const text = linked.replace('rule S {', 'rule S dynamic {');
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(text)).toMatchObject({ ok: true });
  for (const t of [1.0625, 0, 0.4]) {
    view.seek(t);
    const mesh = backend.state.uploads.at(-1);
    if (!mesh) throw Error('missing mesh');
    expectReference(mesh, reference(text, t));
  }
  view.dispose();
});

it('[ANIM-R073] recognizes exact cycle boundaries after conversion to seconds without losing nearby poses', () => {
  for (const [fps, t] of [
    [49, 0],
    [30, 1 / 6],
  ] as const) {
    const text = `startshape S
fps ${fps}
rule S {sample(P,1) sample(P,reverse -1)}
rule P : T {VERTEX}
rule T cyclic {FRAME {} FRAME {x 1}}`;
    expect(xs(text, t)).toEqual([0, 0]);
    expect(xs(text, t + 1e-8)[1]).toBeCloseTo(1 - fps * 1e-8, 12);
  }
});

it('[ANIM-R072] preserves the local clock across spatial resets in both rails and the warp body', () => {
  const text = `${basic}rule S dynamic {LINETO(P) {z .3}}
rule P {sample(W,1) {} CAP}
rule W {RAILWARP(LOW,HIGH) {UVRECT(0,0,1,1) BOX {}}}
rule BOX : NUDGE {VERTEX {x .1 y .1} VERTEX {x .8 y .1} VERTEX {x .8 y .9} VERTEX {x .1 y .9} CLOSE}
rule LOW : T {VERTEX {u 0} VERTEX {u 1 x 2}}
rule HIGH : T {VERTEX {u 0 y 1} VERTEX {u 1 x 2 y 1}}
rule T {FRAME {} FRAME {x 1}}
rule NUDGE {FRAME {} FRAME {x .05}}`;
  const points = ok(run(text)).lineProfiles?.P?.contours?.[0]?.points;
  for (const x of [1.3, 2.7]) {
    for (const y of [0.1, 0.9]) {
      expect(
        points?.some(
          (p) => Math.abs(p.position[0] - x) < 1e-10 && Math.abs(p.position[1] - y) < 1e-10,
        ),
      ).toBe(true);
    }
  }
});
