import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { createModeler } from '../../../src/index.js';
import { parseDocument, validateDocument } from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { fakeBackend } from '../api/helpers.js';
import { error, ok, vertexPositions } from '../evaluator/helpers.js';
import { expectReference, posed, reference, scene } from './retained-helpers.js';

const route = 'rule ROUTE fps 4 spline {FRAME(0){x 1} FRAME(1){x 5}}';
const geometry = 'startshape S\nrule S * ROUTE {VERTEX {}}\n';
function run(text: string, t = 0) {
  return evaluate(scene(text), { seed: 0, t, rng: createMulberry32() });
}
function xs(rule: string) {
  return vertexPositions(ok(run(geometry + rule))).map((p) => p[0]);
}
it('[ANIM-R051] parses timed poses and locates invalid controls', () => {
  const parsed = parse(route);
  if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
  expect(parsed.ast.statements[0]).toMatchObject({
    name: 'ROUTE',
    fps: 4,
    splineTimes: [0, 1],
    body: { items: [{ name: 'FRAME', span: { line: 1 } }, { name: 'FRAME' }] },
  });
  for (const body of [
    '',
    'FRAME(0){}',
    'FRAME(1){} FRAME(2){}',
    'FRAME(0){} FRAME(0){}',
    'FRAME(0){} FRAME(-2){}',
  ]) {
    expect(parse(`rule S spline {\n${body}}`).diagnostics[0]).toMatchObject({
      code: 'LANG-E013',
      span: { line: 2 },
    });
  }
  for (const body of ['VERTEX {}', 'FRAME(0){FRAME {}}', 'FRAME(0){1*{} FRAME {}}']) {
    expect(parse(`rule S spline {${body}}`).diagnostics[0]?.code).toBe('LANG-E009');
  }
  for (const header of ['spline dynamic', 'spline fps 16', '1 spline', 'spline spline']) {
    expect(parse(`rule ROUTE ${header} {FRAME(0){} FRAME(1){}}`).diagnostics[0]?.code).toBe(
      'LANG-E009',
    );
  }
  expect(parse('rule spline { FRAME {} }').ok).toBe(true);
  expect(parse('rule S * T spline {FRAME(0){} FRAME(1){}}').ok).toBe(false);
});
it('[ANIM-R052] preserves keys in IR and rejects inconsistent times or bodies', () => {
  const doc = { irVersion: 1, scene: scene(geometry + route) };
  expect(parseDocument(JSON.stringify(doc)).value).toEqual(doc);
  const rule = doc.scene.rules[1];
  expect(rule?.splineTimes).toEqual([0, 1]);
  for (const change of [
    { body: { kind: 'shape', items: rule?.body.items.map((item) => ({ ...item, profile: 'P' })) } },
    { splineTimes: [0] },
    { splineTimes: [0, 0] },
    { splineTimes: [0, Number.POSITIVE_INFINITY] },
    { splineTimes: [0, 1], body: doc.scene.rules[0]?.body },
  ]) {
    expect(
      validateDocument({ ...doc, scene: { ...doc.scene, rules: [{ ...rule, ...change }] } })
        .diagnostics[0]?.code,
    ).toBe('IR-E002');
  }
});
it('[ANIM-R053] [ANIM-R054] iterates endpoints and Hermite samples with independent poses', () => {
  expect(xs(route)).toEqual([1, 1.625, 3, 4.375, 5]);
  const values = xs('rule ROUTE fps 2 spline {FRAME(0){} FRAME(1){x 3} FRAME(3){x 6}}');
  expect(values).toEqual([0, 1.25, 3, 4.03125, 5, 5.71875, 6]);
  expect(xs(route.replace('fps 4', 'fps 100').replace('FRAME(1)', 'FRAME(.07)'))).toHaveLength(8);
  expect(xs(route.replace('fps 4', 'fps 1e-200').replace('FRAME(1)', 'FRAME(1e-200)'))).toEqual([
    1, 5,
  ]);
  expect(xs(route.replace('FRAME(1)', 'FRAME(.31)'))).toEqual([1, expect.any(Number), 5]);
  expect(error(run(`maxiter 4\n${geometry}${route}`)).code).toBe('EVAL-E011');
  expect(error(run(geometry + route.replace('fps 4', 'fps 1e99'))).code).toBe('EVAL-E011');
});
it('[ANIM-R053] [ANIM-R054] nested camera uses root fps, scoped scale and shortest quaternion arc', () => {
  const text =
    'startshape S\ncamerarule TOUR\nrule S {VERTEX {}} rule TOUR fps 4 { ROUTE {s 2} } rule ROUTE fps 1 spline {FRAME(0){x 1 ry 170} FRAME(1){x 5 ry -170}}';
  expect(ok(run(text, 0.25)).camera?.position[0]).toBeCloseTo(3.25);
  const halfway = ok(run(text, 0.5)).camera;
  expect(Math.abs(halfway?.orientation[1] ?? 0)).toBeCloseTo(1);
  expect(halfway?.position[0]).toBeCloseTo(6);
  expect(ok(run(text, 2)).camera?.position[0]).toBeCloseTo(10);
});
it('[ANIM-R054] retained spline attachments agree with direct evaluation across seeks', () => {
  const text = `startshape S\nduration 1\ncamerarule ROUTE\nrule S : ROUTE {VERTEX {} VERTEX {x 1} VERTEX {y 1}}\n${route}`;
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(text)).toEqual({ ok: true, diagnostics: [] });
  for (const t of [0.375, 1, 0, 0.375]) {
    view.seek(t);
    const mesh = backend.state.uploads[0];
    const frame = backend.state.renders.at(-1);
    if (!mesh || !frame) throw Error('Missing render');
    expectReference(posed(mesh, frame), reference(text, t));
  }
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R054] uses scene or default fps and pairs other tracks by generated index', () => {
  const path = 'rule ROUTE spline {FRAME(0){} FRAME(1){x 2}}';
  expect(xs(path)).toHaveLength(25);
  const text = `fps 2
startshape S
rule S * ROUTE : HEIGHT {VERTEX {}}
rule HEIGHT {FRAME {} FRAME {y 1} FRAME {y 1}}
${path}`;
  expect(vertexPositions(ok(run(text)))).toEqual([
    [0, 0, 0],
    [1, 1, 0],
    [2, 2, 0],
  ]);
});

it('[ANIM-R053] rejects non-finite poses and enforces the remaining nested budget', () => {
  const nested = `maxiter 5
startshape S
rule S * TOUR {VERTEX {}}
rule TOUR fps 4 {FRAME {} ROUTE {}}
${route}`;
  expect(error(run(nested)).code).toBe('EVAL-E011');
  expect(error(run(geometry + route.replace('x 5', 's 1e200 s 1e200'))).code).toBe('EVAL-E008');
});
