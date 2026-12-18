import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { rootFrame } from '../../../src/evaluator/frame.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { fakeBackend } from '../api/helpers.js';
import { error, ok, vertexPositions } from '../evaluator/helpers.js';
import { expectReference, posed, reference, scene } from './retained-helpers.js';

const fields = ['rotation', 'position', 'scale', 'color', 'weight'] as const;
const source = `rule T fps 1 spline {
  FRAME(0) {}
  FRAME(1) { x 2 y 4 z 6 rz 90 s 3 R 1 G 2 B 3 A 4 u 5 v 6 H 7 L 8 }
}`;
const triangle = '{VERTEX {} VERTEX {x .1} VERTEX {y .1}}';
function model(clauses: string, tracks = source, body = '{VERTEX {}}') {
  return `startshape S\nduration 1\nrule S ${clauses} ${body}\n${tracks}`;
}
function run(text: string, t = 0) {
  return evaluate(scene(text), { seed: 0, t, rng: createMulberry32() });
}
function frames(clauses: string, tracks = source, t = 0) {
  return ok(run(model(clauses, tracks), t)).commands.map((cmd) => {
    if (cmd.kind !== 'vertex') throw Error('missing vertex');
    return cmd.frame;
  });
}

it('[ANIM-R067] parses contextual components with spans, inverse and suffixes in v1 JSON', () => {
  const text = model('* ~position(T) : connect(T) : rotation(T)');
  const parsed = parse(text);
  if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
  const rule = parsed.ast.statements[2];
  if (rule?.kind !== 'rule') throw Error('missing');
  const spans = rule.iterators.map(({ span }) => text.slice(span.start, span.end));
  expect(spans).toEqual(['* ~position(T) : connect(T)', ': rotation(T)']);
  expect(rule.iterators[0]).toMatchObject({
    name: 'T',
    inverse: true,
    component: 'position',
    mode: 'iterate',
  });
  const doc = { irVersion: 1 as const, scene: scene(text) };
  expect(doc.scene.rules[0]?.iterators).toEqual([
    {
      mode: 'iterate',
      name: 'T',
      inverse: true,
      component: 'position',
      connections: [{ name: 'T' }],
    },
    { mode: 'attach', name: 'T', component: 'rotation' },
  ]);
  const json = serializeDocument(doc);
  expect(parseDocument(json).value).toEqual(doc);
  for (const bad of [
    { component: 'angles' },
    { component: null },
    { component: 1 },
    { name: '' },
  ]) {
    const value = JSON.parse(json);
    Object.assign(value.scene.rules[0].iterators[0], bad);
    expect(parseDocument(JSON.stringify(value)).diagnostics[0]?.code).toBe('IR-E002');
  }
  for (const field of fields) {
    const plain = model(`: ${field}`, `rule ${field} {FRAME {x 2 s 3}}`);
    expect(scene(plain).rules[0]?.iterators[0]).not.toHaveProperty('component');
    expect(vertexPositions(ok(run(plain)))).toEqual([[2, 0, 0]]);
  }
});

it('[ANIM-R067] diagnoses malformed or unsupported selectors at the offending token', () => {
  for (const operand of [
    'angles(T)',
    'Rotation(T)',
    'rotation()',
    'rotation(T',
    'scale(T,U)',
    'color(~T)',
    'weight(position(T))',
    'T : connect(rotation(T))',
  ]) {
    const diagnostic = parse(model(`: ${operand}`)).diagnostics[0];
    expect(diagnostic).toMatchObject({ code: 'LANG-E014', span: { line: 3 } });
  }
});

it('[ANIM-R068] isolates each channel at timed and indexed poses and reconstructs the original', () => {
  for (const op of [':', '*']) {
    const originals = frames(`${op} T`, source, 0.5);
    for (const field of fields) {
      const key = field === 'rotation' ? 'orientation' : field;
      const selected = frames(`${op} ${field}(T)`, source, 0.5);
      expect(selected).toEqual(originals.map((frame) => ({ ...rootFrame(), [key]: frame[key] })));
    }
    expect(
      frames(`${op} position(T) : rotation(T) : scale(T) : color(T) : weight(T)`, source, 0.5),
    ).toEqual(originals);
  }
  const timed = frames(': rotation(T)', source, 0.5)[0];
  expect(timed?.orientation[2]).toBeCloseTo(Math.sin(Math.PI / 8), 12);
  expect(frames(': weight(T)', source, 0.5)[0]?.weight).toEqual([2.5, 3, 3.5, 4]);
  expect(frames(': color(T)', source, 0.5)[0]?.color).toEqual([0.5, 1, 1.5, 2]);
});

it('[ANIM-R068] composes selected tracks locally and preserves empty and missing indices', () => {
  const tracks = `${source}
rule SHORT {FRAME {x 1 y 1 s 5}}
rule EMPTY {}
rule PATH * position(T) : position(SHORT) : rotation(EMPTY) {FRAME {}}`;
  expect(frames('* PATH', tracks).map((f) => f.position)).toEqual([
    [1, 1, 0],
    [2, 4, 6],
  ]);
  expect(frames('* color(EMPTY)', tracks)).toEqual([]);
  expect(error(run(model(': weight(ABSENT)'))).code).toBe('EVAL-E006');
  const local = `startshape S
rule S { CHILD {x 3 rz 90 s 2 R .25} }
rule CHILD : position(T) {VERTEX {}}
${tracks}`;
  const cmd = ok(run(local, 1)).commands[0];
  if (cmd?.kind !== 'vertex') throw Error('missing');
  expect(cmd.frame.position[0]).toBeCloseTo(-5);
  expect(cmd.frame.position[1]).toBeCloseTo(4);
  expect(cmd.frame.scale).toBe(2);
  expect(cmd.frame.color[0]).toBe(0.25);
});

it('[ANIM-R069] isolates inverse selections on one source and checks only retained scales', () => {
  const all = frames(
    ': ~position(T) : ~rotation(T) : ~scale(T) : ~color(T) : ~weight(T)',
    source,
    0.5,
  )[0];
  expect(all?.position).toEqual([-1, -2, -3]);
  expect(all?.orientation[2]).toBeCloseTo(-Math.sin(Math.PI / 8));
  expect(all?.scale).toBe(0.5);
  expect(all?.color).toEqual([-0.5, -1, -1.5, -2]);
  expect(all?.weight).toEqual([-2.5, -3, -3.5, -4]);
  const crossing = 'rule T fps 1 {FRAME {x 2} FRAME {s -1}}';
  expect(frames(': ~position(T)', crossing, 0.5)[0]?.position[0]).toBe(-2);
  expect(error(run(model(': ~scale(T)', crossing))).code).toBe('ANIM-E007');
  expect(frames('* ~scale(T)', crossing).map((f) => f.scale)).toEqual([1, -1]);
  const singular = 'rule T {FRAME {x 2 s 0}}';
  expect(frames('* ~position(T)', singular)[0]?.position[0]).toBe(-2);
  expect(error(run(model('* ~scale(T)', singular))).code).toBe('ANIM-E007');
});

const swing = `rule DRIVER fps 1 spline {FRAME(0){x -2 y 3} FRAME(1){x 2 y 3}}
rule GUIDE fps 1 spline {FRAME(0){x -1 s -1 rz -15 R 1} FRAME(1){x 1 s 1 rz 15 R 2}}
rule SWING * DRIVER : connect(GUIDE) {FRAME {}}`;

it('[ANIM-R069] resolves live connections before selection and applies suffixes after inversion', () => {
  const pivot = frames(': rotation(SWING)', swing, 0.25)[0];
  expect(pivot?.position).toEqual([0, 0, 0]);
  expect(pivot?.orientation[2]).toBeCloseTo(-Math.sin(Math.PI / 24), 12);
  expect(frames(': ~rotation(SWING)', swing, 0.25)[0]?.orientation[2]).toBeCloseTo(
    Math.sin(Math.PI / 24),
    12,
  );
  expect(error(run(model(': ~scale(SWING)', swing))).code).toBe('ANIM-E007');
  const second = `${swing}
rule RAIL fps 1 spline {FRAME(0){x -3 y 1 s 2} FRAME(1){x 3 y 1 s 2}}
rule NEXT * ~position(SWING) : connect(RAIL) {FRAME {}}`;
  expect(frames(': NEXT', second, 0.25)[0]).toMatchObject({ position: [1, 1, 0], scale: 2 });
  expect(frames('* rotation(SWING) : connect(RAIL)', second).map((f) => f.position)).toEqual([
    [0, 1, 0],
    [0, 1, 0],
  ]);
});

it('[ANIM-R070] retains selected motion while discarding unrelated scale and attribute variation', () => {
  for (const [clause, tracks] of [
    [': rotation(T)', source],
    [': position(T)', source],
    [': ~rotation(SWING)', swing],
  ] as const) {
    const text = model(clause, tracks, triangle);
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(text)).toMatchObject({ ok: true });
    for (const t of [0.25, 1, 0.625, 0, 0.25]) {
      view.seek(t);
      const mesh = backend.state.uploads[0];
      const frame = backend.state.renders.at(-1);
      if (!mesh || !frame) throw Error('missing render');
      expectReference(posed(mesh, frame), reference(text, t));
    }
    expect(backend.state.uploads).toHaveLength(1);
    view.dispose();
  }
});

it('[ANIM-R070] keeps varying geometry attributes explicit and supports dynamic selection', () => {
  for (const field of ['color', 'weight']) {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    const clause = `: ${field}(T)`;
    expect(view.compile(model(clause, source, triangle))).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'ANIM-E005' }],
    });
    const text = model(`${clause} dynamic`, source, triangle);
    expect(view.compile(text)).toMatchObject({ ok: true });
    view.seek(0.5);
    const mesh = backend.state.uploads.at(-1);
    expect(mesh?.colors).toEqual(reference(text, 0.5).colors);
    expect(mesh?.weights).toEqual(reference(text, 0.5).weights);
    view.dispose();
  }
});

it('[ANIM-R070] still checks a missed connection with constant selected rotation', () => {
  const tracks = `rule T fps 1 {FRAME {} FRAME {x 3}}
rule G {FRAME {y 1} FRAME {y 2}}
rule LINK * T : connect(G,1) {FRAME {}}`;
  const view = createModeler({ backend: fakeBackend() });
  expect(view.compile(model(': rotation(LINK)', tracks, triangle))).toMatchObject({ ok: true });
  expect(() => view.seek(1)).toThrow(expect.objectContaining({ code: 'ANIM-E008' }));
  expect(() => view.seek(0)).not.toThrow();
  view.dispose();
});

it('[ANIM-R070] ignores discarded inputs when a selected driver leaves a connection stationary', () => {
  const text = model(
    ': rotation(T) : connect(G)',
    `${source}
rule G fps 1 spline { FRAME(0) {x -1} FRAME(1) {x 1 s 2 R 1} }`,
    triangle,
  );
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(text)).toMatchObject({ ok: true });
  view.seek(1);
  expect(backend.state.uploads).toHaveLength(1);
  expect(backend.state.renders.at(-1)?.bones).toHaveLength(1);
  view.dispose();
});
