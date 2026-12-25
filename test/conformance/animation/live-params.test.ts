import { afterEach, expect, it, vi } from 'vitest';
import * as evaluator from '../../../src/evaluator/index.js';
import * as geometry from '../../../src/geometry/index.js';
import { createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { expectModelerError, fakeBackend } from '../api/helpers.js';
import { ManualScheduler, expectReference, reference } from './retained-helpers.js';

const joint = 'param live float Shoulder = 0 [-90, 90]';
const arm = `startshape ROOT
${joint}
param live int Elbow = 0 [-180, 180]
param float Size = 0.1
rule ROOT { TRI {} UPPER { rz $Shoulder } }
rule UPPER { TRI { y .1 } TRI { y .2 } LOWER { y .4 rz $Elbow } }
rule LOWER { TRI { y .3 } }
rule TRI { s $Size VERTEX {} VERTEX { x 1 } VERTEX { y 1 } }`;
const animated = arm.replace(
  'rule LOWER {',
  'duration 4\nrule T fps 1 {FRAME {} FRAME {x .4 rx 25}}\nrule LOWER : T {',
);
function oracle(source: string, shoulder: number, elbow: number, time = 0) {
  return reference(
    source
      .replaceAll('param live ', 'param ')
      .replace('Shoulder = 0', `Shoulder = ${shoulder}`)
      .replace('Elbow = 0', `Elbow = ${elbow}`),
    time,
  );
}
afterEach(() => vi.restoreAllMocks());

it('[PARAM-R007] binds imported live declarations and rejects non-pose uses', () => {
  const view = createModeler({ backend: fakeBackend(), resolver: { resolve: () => joint } });
  const source = 'import "joints"\nstartshape S\nrule S { BALL { rz $Shoulder } }';
  expect(view.compile(source)).toMatchObject({ ok: true });
  expect(view.getParams()[0]).toMatchObject({ live: true, min: -90, max: 90 });
  const scale = source.replace('rz $Shoulder', 'rz $Shoulder s $Size');
  expect(view.compile(`${scale}\nparam float Size = .2`)).toMatchObject({ ok: true });
  expect(view.compile(source.replace('rz $Shoulder', 'rz $Shoulder s +.2'))).toMatchObject({
    ok: true,
  });
  for (const bad of ['float Shoulder = 0', 'bool Shoulder = true', 'int Shoulder = 1.5 [0,2]']) {
    expect(view.compile(`param live ${bad}\nstartshape S\nrule S {}`)).toMatchObject({
      diagnostics: [{ code: 'PARAM-E001' }],
    });
  }
  for (const body of [
    's $Shoulder',
    'R $Shoulder',
    'rz $Shoulder inverse',
    '2*{x $Shoulder} BALL {}',
    '$Shoulder*{x 1} BALL {}',
  ]) {
    expect(view.compile(source.replace('BALL { rz $Shoulder }', body)), body).toMatchObject({
      diagnostics: [{ code: 'PARAM-E005' }],
    });
  }
  for (const extra of [
    'duration $Shoulder',
    `linerule P
rule P {RAILWARP(LOW,HIGH) {UVRECT(0,0,1,1) VERTEX {} VERTEX {x 1} VERTEX {y 1} CLOSE} CAP}
rule LOW {VERTEX {} VERTEX {x 2 u 1}}
rule HIGH {x $Shoulder VERTEX {y 1} VERTEX {y 1 x 2 u 1}}`,
    'camerarule C\nrule C {FRAME {ry $Shoulder} FRAME {}}',
    'linerule P\nrule P { VERTEX {x $Shoulder} }',
  ]) {
    expect(view.compile(`${source}\n${extra}`), extra).toMatchObject({
      diagnostics: [{ code: 'PARAM-E005' }],
    });
  }
  view.dispose();
});

it('[IR-R041] preserves initial values, units and live ranges across serialization', () => {
  const source = `${joint}\nstartshape S\nrule S { ry $Shoulder x $Shoulder rz $Shoulder r }`;
  const parsed = parse(source);
  if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
  const result = lowerProgram(parsed.ast, source, { params: { Shoulder: 45 } });
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  const json = serializeDocument(result.document);
  expect(parseDocument(json).value).toEqual(result.document);
  expect(result.document.scene.rules[0]?.body.items).toMatchObject([
    { value: Math.PI / 4, live: { name: 'Shoulder', angleMode: 'degrees', min: -90, max: 90 } },
    { value: 45, live: { angleMode: null } },
    { value: 45, live: { angleMode: 'r' } },
  ]);
  for (const bad of [
    json.replace('"max":90', '"max":-91'),
    json.replace('"key":"ry"', '"key":"s"'),
    json.replace('"angleMode":"r"', '"angleMode":"degrees"'),
  ])
    expect(parseDocument(bad)).toMatchObject({ ok: false, diagnostics: [{ code: 'IR-E002' }] });
});

it('[ANIM-R080] allocates one binding per used joint even at zero and enforces retention', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(arm)).toMatchObject({ ok: true });
  expect(Array.from(backend.state.uploads[0]?.bones ?? [])).toEqual([
    0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2,
  ]);
  for (const bad of [
    arm.replace('rule LOWER {', 'rule LOWER dynamic {'),
    arm.replace('rz $Elbow', 'x $Elbow').replace('[-180, 180]', '[-180, 1e31]'),
    arm.replace('rule LOWER {', 'rule LOWER { HASH {}'),
  ])
    expect(view.compile(bad)).toMatchObject({ ok: false, diagnostics: [{ code: 'ANIM-E005' }] });
  const limited = createModeler({
    backend: {
      ...backend,
      getCapabilities: () => ({
        contractVersion: 1,
        technology: 'custom',
        mode: 'custom',
        supportedFeatures: [],
        enabledFeatures: [],
        maxBones: 2,
      }),
    },
  });
  expect(limited.compile(arm)).toMatchObject({ ok: false, diagnostics: [{ code: 'ANIM-E005' }] });
  limited.dispose();
  view.dispose();
});

it('[ANIM-R081] replays joints and tracks without evaluation, mesh work or uploads', async () => {
  const expected = oracle(animated, 45, -60, 0.5);
  const later = oracle(animated, 45, -60, 0.75);
  const backend = fakeBackend();
  const scheduler = new ManualScheduler();
  const view = createModeler({ backend, scheduler });
  expect(view.compile(animated)).toMatchObject({ ok: true });
  view.seek(0.5);
  const initial = view.exportSTL();
  const builds = vi.spyOn(geometry, 'buildGeometry');
  const evaluations = vi.spyOn(evaluator, 'evaluateForAnimation');
  const progress = vi.fn();
  view.onProgress(progress);
  view.play();
  progress.mockClear();
  view.setLiveParams({ Shoulder: 45 });
  view.setLiveParams({ Elbow: -60 });
  expect(progress).not.toHaveBeenCalled();
  expect(backend.state.renders.at(-1)?.time).toBe(0.5);
  expectReference(view.getGeometry(), expected);
  const posed = view.exportSTL();
  expect(posed).not.toEqual(initial);
  const bones = backend.state.renders.at(-1)?.bones;
  await view.exportPNG(4, 4);
  expect(backend.state.renders.at(-1)?.bones).toEqual(bones);
  scheduler.advance(250);
  expectReference(view.getGeometry(), later);
  view.seek(0.5);
  expect(view.exportSTL()).toEqual(posed);
  expect(builds).not.toHaveBeenCalled();
  expect(evaluations).not.toHaveBeenCalled();
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R081] samples translations and angle units in geometry and light placement', () => {
  const source = `${joint.replace('[-90, 90]', '[-2, 2]')}\nstartshape S\nlightrule L\nrule L {LIGHT {x $Shoulder}}\nrule S {y $Shoulder rx $Shoulder r VERTEX {} VERTEX {y 1} VERTEX {x 1}}`;
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(source)).toMatchObject({ ok: true });
  view.setLiveParams({ Shoulder: 1.5 });
  expectReference(view.getGeometry(), oracle(source, 1.5, 0));
  expect(backend.state.renders.at(-1)?.lights?.[0]?.position[0]).toBe(1.5);
  view.dispose();
});

it('[API-R050] applies validated patches atomically and isolates pending replacements', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend, params: { Elbow: 30 } });
  expectModelerError(() => view.setLiveParams({}), 'API-E004');
  expect(view.compile(arm)).toMatchObject({ ok: true });
  expect(view.getParams().map((p) => p.live)).toEqual([true, true, undefined]);
  view.setParams({ Elbow: 10, Size: 0.2 });
  view.setLiveParams({ Shoulder: 15 });
  expectReference(view.getGeometry(), oracle(arm, 15, 30));
  expect(view.getParamValues()).toEqual({ Shoulder: 15, Elbow: 10, Size: 0.2 });
  const renders = backend.state.renders.length;
  view.setLiveParams({});
  for (const patch of [
    { Shoulder: 30, Elbow: 0.5 },
    { Size: 1 },
    { Unknown: 0 },
    { Shoulder: 91 },
    { Shoulder: Number.NaN },
    null,
    [],
    { Shoulder: '10' },
  ]) {
    expectModelerError(() => view.setLiveParams(patch as never), 'API-E004');
  }
  expect(backend.state.renders).toHaveLength(renders);
  backend.setRenderError(Error('submit'));
  expectModelerError(() => view.setLiveParams({ Shoulder: 25 }), 'API-E004');
  expectReference(view.getGeometry(), oracle(arm, 15, 30));
  expect(view.getParamValues()).toEqual({ Shoulder: 15, Elbow: 10, Size: 0.2 });
  expect(backend.state.uploads).toHaveLength(1);
  backend.setRenderError(undefined);
  backend.setAvailable(false);
  view.setLiveParams({ Shoulder: 90, Elbow: -180 });
  expectReference(view.getGeometry(), oracle(arm, 90, -180));
  backend.setAvailable(true);
  view.seek(0);
  expect(backend.state.renders.at(-1)?.bones).toHaveLength(3);
  view.dispose();
  expectModelerError(() => view.setLiveParams({}), 'API-E001');
});
