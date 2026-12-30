import { afterEach, expect, it, vi } from 'vitest';
import * as evaluator from '../../../src/evaluator/index.js';
import * as geometry from '../../../src/geometry/index.js';
import { type LiveValue, type Quaternion, createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument, validateDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { expectModelerError, fakeBackend } from '../api/helpers.js';
import { expectReference, reference } from './retained-helpers.js';

afterEach(() => vi.restoreAllMocks());

const identity: Quaternion = [0, 0, 0, 1];
const turn: Quaternion = [0, 0, 1, 1];
const declaration = 'param live quaternion Orientation';
const source = `startshape S
${declaration}
param live float X = 0 [-2,2]
rule S { BALL { x $X q $Orientation y .2 } }`;

it('[PARAM-R008] binds identity and qualified quaternion references without reserving q', () => {
  const view = createModeler({
    backend: fakeBackend(),
    resolver: {
      resolve: () => `${declaration}\nrule PART { ANCHOR["end"] {q $Orientation x 1} }`,
      resolveParams: () => ({ Orientation: [0, 0, 2, 0] }),
    },
  });
  expect(view.compile(source).ok).toBe(true);
  expect(view.getParams()[0]).toEqual({
    name: 'Orientation',
    live: true,
    type: 'quaternion',
    defaultValue: identity,
    min: null,
    max: null,
    items: null,
  });
  expect(view.getLiveParams()).toEqual({ Orientation: identity, X: 0 });
  expect(view.compile('import "part" as A\nstartshape S\nrule S { A.PART {} }')).toMatchObject({
    ok: true,
  });
  expect(view.getLiveParams()).toEqual({ 'A.Orientation': [0, 0, 1, 0] });
  expect(view.getAnchor('end')?.position[0]).toBe(-1);
  view.setLiveParams({ 'A.Orientation': identity });
  expect(view.getAnchor('end')?.position[0]).toBe(1);
  view.setParams({});
  expect(
    view.compile('param int N = 2\nstartshape S\nrule S { q {} q $N*{x 1} BALL {} }\nrule q {}').ok,
  ).toBe(true);
  view.dispose();
});

it('[PARAM-R008] rejects scalar coercion, initializers, increments and track use', () => {
  const view = createModeler({ backend: fakeBackend() });
  for (const [text, code] of [
    [source.replace('live quaternion', 'quaternion'), 'PARAM-E001'],
    [source.replace('q $Orientation', 'q $Unknown'), 'PARAM-E003'],
    [source.replace('q $Orientation', 'q $X'), 'PARAM-E005'],
    [source.replace('q $Orientation', 'rx $Orientation'), 'PARAM-E005'],
    [
      source.replace('BALL { x $X q $Orientation y .2 }', '2*{q $Orientation} BALL {}'),
      'PARAM-E005',
    ],
    [`${source}\npreset P {Orientation=1}`, 'PARAM-E004'],
    [
      `${source.replace('rule S {', 'rule S : T {')}\nrule T {FRAME {q $Orientation}}`,
      'PARAM-E005',
    ],
    [source.replace('rule S {', 'rule S dynamic {'), 'ANIM-E005'],
  ] as const)
    expect(view.compile(text), text).toMatchObject({ ok: false, diagnostics: [{ code }] });
  for (const suffix of [' = 1', ' [0,1]', ' { a,b }'])
    expect(view.compile(source.replace(declaration, declaration + suffix)).ok).toBe(false);
  view.dispose();
});

it('[IR-R049] validates normalized quaternion provenance and transform bindings', () => {
  const parsed = parse(source);
  if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
  const result = lowerProgram(parsed.ast, source, { params: { Orientation: [0, 0, 2, 0] } });
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  const json = serializeDocument(result.document);
  expect(parseDocument(json).value).toEqual(result.document);
  const doc = JSON.parse(json);
  const tr = doc.scene.rules[0].body.items[0].body.items[1];
  expect(tr).toMatchObject({
    key: 'q',
    unit: null,
    value: [0, 0, 1, 0],
    live: { name: 'Orientation' },
  });
  for (const patch of [
    { value: 0 },
    { value: [0, 0, 2, 0] },
    { key: 'rx' },
    { unit: 'degrees' },
    { live: null },
    { live: { name: '' } },
    { live: { name: 'Q', min: 0 } },
  ]) {
    const prev = { ...tr };
    Object.assign(tr, patch);
    expect(validateDocument(doc)).toMatchObject({ ok: false, diagnostics: [{ code: 'IR-E002' }] });
    Object.assign(tr, prev);
  }
  for (const bad of [
    [0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 2],
    [0, Number.POSITIVE_INFINITY, 0, 1],
  ]) {
    doc.scene.paramValues.Orientation = bad;
    expect(validateDocument(doc)).toMatchObject({
      ok: false,
      diagnostics: [{ code: bad.includes(Number.POSITIVE_INFINITY) ? 'IR-E003' : 'IR-E002' }],
    });
  }
});

it('[ANIM-R090] composes local rotations with tracks, live translation and child anchors without mesh work', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  const body = `startshape S
duration 2
rule S : T { ARM["mount"] { x $X q $Orientation } }
rule ARM { TIP { x 1 q $Joint } }
rule TIP { ANCHOR["end"] {y 1} VERTEX {} VERTEX {x .2} VERTEX {y .2} }
rule T fps 1 {FRAME {} FRAME {z 1}}`;
  const model = `${declaration}\nparam live quaternion Joint\nparam live float X = 0 [-2,2]\n${body}`;
  const expected = reference(
    body.replace('$X', '1').replace('q $Orientation', 'rz 90').replace('q $Joint', 'rx 90'),
    0.5,
  );
  expect(view.compile(model)).toMatchObject({ ok: true });
  const initial = view.exportSTL();
  const builds = vi.spyOn(geometry, 'buildGeometry');
  const evaluations = vi.spyOn(evaluator, 'evaluateForAnimation');
  view.batch(() => {
    view.setLiveParams({ X: 1, Orientation: turn, Joint: [1, 0, 0, 1] });
    view.seek(0.5);
  });
  expect(backend.state.renders).toHaveLength(2);
  expect(view.getAnchor('mount')?.position).toEqual([1, 0, 0.5]);
  const end = view.getAnchor('end');
  for (const [i, n] of [1, 1, 1.5].entries()) expect(end?.position[i]).toBeCloseTo(n, 10);
  expectReference(view.getGeometry(), expected);
  const moved = view.exportSTL();
  expect(moved).not.toEqual(initial);
  view.seek(1);
  view.seek(0.5);
  expect(view.exportSTL()).toEqual(moved);
  expect(backend.state.uploads).toHaveLength(1);
  expect(builds).not.toHaveBeenCalled();
  expect(evaluations).not.toHaveBeenCalled();
  view.dispose();
});

it('[API-R067] normalizes and isolates tuples across mixed patches, getters and staged overrides', () => {
  const seed: [number, number, number, number] = [0, 2, 0, 0];
  const view = createModeler({ backend: fakeBackend(), params: { Orientation: seed } });
  seed[1] = 0;
  expect(view.compile(source)).toMatchObject({ ok: true });
  expect(view.getLiveParams().Orientation).toEqual([0, 1, 0, 0]);
  const input: [number, number, number, number] = [0, 0, -2, 0];
  view.setLiveParams({ Orientation: input, X: 1 });
  input[2] = 0;
  for (const a of [
    view.getLiveParams().Orientation,
    view.getParamValues().Orientation,
    view.getParams()[0]?.defaultValue,
  ]) {
    if (!Array.isArray(a)) throw Error('missing quaternion');
    Reflect.set(a, 0, 23);
  }
  const current = { Orientation: [0, 0, -1, 0], X: 1 };
  expect(view.getLiveParams()).toEqual(current);
  expect(view.getParamValues()).toEqual(current);
  expect(view.getParams()[0]?.defaultValue).toEqual(identity);
  view.setParams({ Orientation: identity });
  const before = view.exportGLB();
  for (const bad of [
    0,
    [1, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 1e-12],
    [1, 0, 0, 0, 1],
    [0, 0, Number.NaN, 1],
    [0, 0, 0, Number.POSITIVE_INFINITY],
    Array(4),
    [0, 0, '1', 1],
    new Float32Array(identity),
  ]) {
    expectModelerError(
      () => view.setLiveParams({ X: 2, Orientation: bad as LiveValue }),
      'API-E004',
    );
  }
  expectModelerError(() => view.setLiveParams({ X: identity }), 'API-E004');
  expect(view.getLiveParams()).toEqual(current);
  expect(view.getParamValues()).toEqual({ Orientation: identity });
  expect(view.exportGLB()).toEqual(before);
  view.setLiveParams({ X: 2 });
  expect(view.getLiveParams().Orientation).toEqual(current.Orientation);
  expect(view.compile(source).ok).toBe(true);
  expect(view.getLiveParams()).toEqual({ X: 2, Orientation: identity });
  view.dispose();
});
