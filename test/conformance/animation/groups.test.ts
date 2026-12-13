import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import * as evaluator from '../../../src/evaluator/index.js';
import * as geometry from '../../../src/geometry/index.js';
import { createModeler } from '../../../src/index.js';
import type { RenderFrame } from '../../../src/render/index.js';
import { fakeBackend } from '../api/helpers.js';
import { withDynamicRoot } from './retained-helpers.js';
import { ManualScheduler, expectReference, posed, reference } from './retained-helpers.js';

const GROUPS = readFileSync(
  new URL('../../fixtures/models/anim-translation-groups.mdg', import.meta.url),
  'utf8',
);
const TRI = 'rule TRI { VERTEX {} VERTEX {x .4} VERTEX {y .3} }';
const MOVE = 'rule MOVE fps 1 { FRAME {} FRAME {x .37 y .29 z .43} FRAME {x -.37 y -.29 z -.43} }';
const basic = (body: string, extra = '') =>
  `startshape S\nduration 2\nmaxiter 500\nrule S { ${body} }\n${TRI}\n${MOVE}\n${extra}`;
function lastFrame(frames: readonly RenderFrame[]): RenderFrame {
  const frame = frames.at(-1);
  if (!frame) throw new Error('missing pose');
  return frame;
}
function compile(source: string, materials = false) {
  const backend = fakeBackend();
  const scheduler = new ManualScheduler();
  const view = createModeler({
    backend: materials
      ? {
          ...backend,
          getCapabilities: () => ({
            contractVersion: 1,
            technology: 'custom',
            mode: 'custom',
            supportedFeatures: [],
            enabledFeatures: [],
            supportedMaterialModels: ['surface-v1'],
          }),
        }
      : backend,
    scheduler,
  });
  expect(view.compile(source)).toEqual({ ok: true, diagnostics: [] });
  const buffers = backend.state.uploads[0];
  if (!buffers) throw new Error('missing mesh');
  return { view, backend, scheduler, buffers };
}
afterEach(() => vi.restoreAllMocks());

it('[ANIM-R032] shares helper triangles, caps and beveled extrusions per occurrence with nested child motion', () => {
  const { view, backend, buffers } = compile(GROUPS);
  expect(new Set(buffers.bones)).toEqual(new Set([0, 1, 2]));
  expect(buffers.bones.filter((bone) => bone === 1).length).toBeGreaterThan(36);
  for (const t of [0, 0.125, 0.5, 1.375, 2.25, 3.75, 4]) {
    view.seek(t);
    expectReference(posed(buffers, lastFrame(backend.state.renders)), reference(GROUPS, t));
  }
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R032] [ANIM-R034] keeps repeated instances independent and deduplicates many triangles into one slot', () => {
  const source = basic('OBJECT {} OBJECT {x 1}', 'rule OBJECT : MOVE { 40*{y .01} TRI {} }');
  const { view, backend, buffers } = compile(source);
  expect(new Set(buffers.bones)).toEqual(new Set([1, 2]));
  view.seek(0.375);
  expectReference(posed(buffers, lastFrame(backend.state.renders)), reference(source, 0.375));
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R034] does no mesh work or mesh reads on seek/playback and preserves current-pose exports', () => {
  const { view, backend, buffers, scheduler } = compile(GROUPS);
  const initialSTL = view.exportSTL();
  view.seek(0.375);
  const directSTL = view.exportSTL();
  const directPose = backend.state.renders.at(-1)?.bones;
  expect(directSTL).not.toEqual(initialSTL);
  view.seek(0);
  const evaluate = vi.spyOn(evaluator, 'evaluate');
  const record = vi.spyOn(evaluator, 'evaluateForAnimation');
  const build = vi.spyOn(geometry, 'buildGeometry');
  const stringify = vi.spyOn(JSON, 'stringify');
  const saved = buffers.positions;
  Object.defineProperty(buffers, 'positions', {
    configurable: true,
    get() {
      throw new Error('mesh scan');
    },
  });
  view.play();
  scheduler.advance(375);
  view.pause();
  expect(backend.state.renders.at(-1)?.bones).toEqual(directPose);
  expect(evaluate).not.toHaveBeenCalled();
  expect(record).not.toHaveBeenCalled();
  expect(build).not.toHaveBeenCalled();
  expect(stringify).not.toHaveBeenCalled();
  Object.defineProperty(buffers, 'positions', { value: saved });
  expect(view.exportSTL()).toEqual(directSTL);
  view.seek(1.7);
  view.seek(0.375);
  expect(view.exportSTL()).toEqual(directSTL);
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it.each(['FRAME {s 1.2}', 'FRAME {R .2}'])(
  '[ANIM-R033] checks intermediate keys for %s even when the last key returns to its start',
  (middle) => {
    const source = basic(
      'OBJECT {}',
      `rule OBJECT : UNSAFE { TRI {} }\nrule UNSAFE fps 1 {FRAME {} ${middle} FRAME {${middle.includes('rz') ? 'rz -60' : middle.includes('s') ? 's .8333333333333334' : 'R -.2'}}}`,
    );
    const { view, backend, buffers } = compile(withDynamicRoot(source));
    expect(new Set(buffers.bones)).toEqual(new Set([0]));
    view.seek(0.5);
    expect(backend.state.uploads.at(-1)).toEqual(reference(source, 0.5));
    expect(backend.state.uploads).toHaveLength(2);
    view.dispose();
  },
);

it.each([
  'rule OBJECT : MOVE { VERTEX {} }\nrule S { OBJECT {} VERTEX {x .4} VERTEX {y .3} }',
  'rule OBJECT : MOVE { VERTEX {} VERTEX {x .4} LINETO {z .3} VERTEX {y .3} }\nrule S { OBJECT {} }',
])('[ANIM-R033] rejects cross-scope or interleaved triangle triples: %s', (rules) => {
  const source = `startshape S\nduration 2\n${MOVE}\n${rules}`;
  const { view, backend, buffers } = compile(withDynamicRoot(source));
  expect(new Set(buffers.bones)).toEqual(new Set([0]));
  view.seek(0.5);
  expect(backend.state.uploads.at(-1)).toEqual(reference(source, 0.5));
  view.dispose();
});

it('[ANIM-R033] preserves explicit dynamic, large-cancellation and palette-overflow fallbacks', () => {
  for (const source of [
    basic('OBJECT {}', 'rule OBJECT : MOVE dynamic {TRI {}}'),
    basic('OBJECT {}', 'rule OBJECT : MOVE {TRI {x 10000000000000000 x -10000000000000000}}'),
    basic('32*{x .01} OBJECT {}', 'rule OBJECT : MOVE {TRI {}}'),
  ]) {
    const { view, backend, buffers } = compile(withDynamicRoot(source));
    expect(new Set(buffers.bones)).toEqual(new Set([0]));
    view.seek(0.5);
    expect(backend.state.uploads.at(-1)).toEqual(reference(source, 0.5));
    view.dispose();
  }
});

it('[ANIM-R032] [ANIM-R033] shares the 31-slot budget with independently rotating leaf bindings', () => {
  const root = basic(
    '30*{x .01} OBJECT {} BALL_PART {}',
    'rule OBJECT : MOVE {TRI {}}\nrule BALL_PART : SPIN { BALL {s .1} }\nrule SPIN fps 1 {FRAME {} FRAME {rz 90}}',
  );
  const a = compile(root);
  a.view.seek(0.5);
  expect(a.backend.state.renders.at(-1)?.bones).toHaveLength(32);
  expect(a.backend.state.uploads).toHaveLength(1);
  a.view.dispose();
  const b = compile(withDynamicRoot(root.replace('30*', '31*')));
  expect(new Set(b.buffers.bones)).toEqual(new Set([0]));
  b.view.dispose();
});

it('[ANIM-R033] preserves quantized edge-collapse bevels and cross-root cap paths on CPU', () => {
  for (const source of [
    GROUPS.replace(' R .03 u .1', '').replace('segments 3', 'segments 3 edgecollapse true'),
    basic(
      'OBJECT {} OBJECT {x .5}',
      'rule OBJECT : MOVE {LINETO(P) {z .3}}\nrule P { VERTEX {x -.1 y -.1} VERTEX {x .1 y -.1} VERTEX {x .1 y .1} VERTEX {x -.1 y .1} CLOSE CAP }',
    ),
  ]) {
    const { view, backend, buffers } = compile(withDynamicRoot(source));
    expect(new Set(buffers.bones)).toEqual(new Set([0]));
    view.seek(0.5);
    expect(backend.state.uploads.at(-1)).toEqual(reference(source, 0.5));
    view.dispose();
  }
});

it('[ANIM-R033] keeps near-tangent cap direction and face-winding predicates on CPU', () => {
  const cap =
    'startshape S\nduration 1\nrule S : MOVE {MOVETO {} LINETO(P) {x .1 z -0.000000000000000001}}\nrule MOVE fps 1 {FRAME {} FRAME {z .1}}\nrule P {VERTEX {x -.1 y -.1} VERTEX {x .1 y -.1} VERTEX {x .1 y .1} VERTEX {x -.1 y .1} CLOSE CAP}';
  const tangent = basic(
    'OBJECT {}',
    'rule OBJECT : MOVE {MOVETO {} LINETO(P) {z 1}}\nrule P {VERTEX {x -.1 ry 90} VERTEX {x .1 ry 90}}',
  );
  for (const source of [cap, tangent]) {
    const { view, backend, buffers } = compile(withDynamicRoot(source));
    expect(new Set(buffers.bones)).toEqual(new Set([0]));
    view.seek(0.5);
    expect(backend.state.uploads.at(-1)).toEqual(reference(source, 0.5));
    view.dispose();
  }
});

const OUTER =
  'VERTEX {x -.3 y -.25 rz 225 ry 90} VERTEX {x .3 y -.25 rz 315 ry 90} VERTEX {x .3 y .25 rz 45 ry 90} VERTEX {x -.3 y .25 rz 135 ry 90} CLOSE';
const INNER =
  'VERTEX {x -.1 y -.1 rz 45 ry 90} VERTEX {x -.1 y .1 rz 315 ry 90} VERTEX {x .1 y .1 rz 225 ry 90} VERTEX {x .1 y -.1 rz 135 ry 90} CLOSE';
it.each([
  `${OUTER} CAP`,
  `${OUTER}`,
  `CONTOUR {${OUTER}} CONTOUR {${INNER}} CAP`,
  `CONTOUR {${OUTER}} CONTOUR {${INNER}} CAP BEVEL {width .02 depth .03 segments 2}`,
])(
  '[ANIM-R032] [ANIM-R034] retains well-conditioned multi-segment or compound axial profile: %s',
  (profile) => {
    const beveled = profile.includes('BEVEL');
    const source = basic(
      'OBJECT {rx 23 rz 11 s .8}',
      `rule OBJECT : MOVE {MOVETO {} LINETO(P) {z .3} ${beveled ? '' : 'LINETO(P) {z .2}'}}\nrule P {${profile}}`,
    );
    const { view, backend, buffers } = compile(source);
    expect(new Set(buffers.bones)).toEqual(new Set([1]));
    for (const t of [0.125, 0.375, 1.25, 2]) {
      view.seek(t);
      expectReference(posed(buffers, lastFrame(backend.state.renders)), reference(source, t));
    }
    expect(backend.state.uploads).toHaveLength(1);
    view.dispose();
  },
);

it('[ANIM-R032] keeps distinct matrix semantics for a group and leaf sharing an attachment', () => {
  const source = basic('OBJECT {rz 37 s .5}', 'rule OBJECT : MOVE {TRI {} BALL {}}');
  const { view, backend, buffers } = compile(source);
  expect(new Set(buffers.bones)).toEqual(new Set([1]));
  view.seek(0.375);
  expectReference(posed(buffers, lastFrame(backend.state.renders)), reference(source, 0.375));
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R033] isolates otherwise eligible profile paths across roots', () => {
  const source = basic(
    'OBJECT {} OBJECT {x .5}',
    `rule OBJECT : MOVE {LINETO(P) {z .3}}\nrule P {${OUTER} CAP}`,
  );
  const separate = source.replace('rule OBJECT : MOVE {', 'rule OBJECT : MOVE {MOVETO {}');
  const admitted = compile(separate);
  expect(new Set(admitted.buffers.bones)).toEqual(new Set([1, 2]));
  admitted.view.dispose();
  const rejected = compile(withDynamicRoot(source));
  expect(new Set(rejected.buffers.bones)).toEqual(new Set([0]));
  rejected.view.seek(0.375);
  expect(rejected.backend.state.uploads.at(-1)).toEqual(reference(source, 0.375));
  rejected.view.dispose();
});

it('[ANIM-R034] captures the current group pose without reuploading or advancing time', async () => {
  const { view, backend } = compile(GROUPS);
  view.seek(0.75);
  const frame = lastFrame(backend.state.renders);
  expect((await view.exportPNG(2, 2)).type).toBe('image/png');
  expect(lastFrame(backend.state.renders)).toEqual(frame);
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R034] preserves static material tables and per-triangle IDs in translated groups', () => {
  const source = basic(
    'OBJECT {}',
    'rule OBJECT : MOVE {MATERIAL {glossiness .7} TRI {} MATERIAL {glossiness .2} TRI {z .1 R .2 u .4}}',
  );
  const { view, backend, buffers } = compile(source, true);
  view.seek(0.375);
  const expected = reference(source, 0.375);
  expectReference(posed(buffers, lastFrame(backend.state.renders)), expected);
  expect(buffers.materials).toEqual(expected.materials);
  expect(buffers.materialIds).toEqual(expected.materialIds);
  expect(new Set(buffers.bones)).toEqual(new Set([1]));
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it.each(['FRAME {s 1.2}', 'FRAME {u .2}'])(
  '[ANIM-R033] checks varying ancestors above a translating child: %s',
  (middle) => {
    const source = basic(
      'PARENT {}',
      `rule PARENT : UNSAFE {CHILD {}}\nrule CHILD : MOVE {TRI {}}\nrule UNSAFE fps 1 {FRAME {} ${middle} FRAME {${middle.includes('rz') ? 'rz -60' : middle.includes('s') ? 's .8333333333333334' : 'u -.2'}}}`,
    );
    const { view, backend, buffers } = compile(withDynamicRoot(source));
    expect(new Set(buffers.bones)).toEqual(new Set([0]));
    view.seek(0.375);
    expect(backend.state.uploads.at(-1)).toEqual(reference(source, 0.375));
    expect(backend.state.uploads).toHaveLength(2);
    view.dispose();
  },
);

it('[ANIM-R032] bakes indexed rotation placements beneath a moving scope into one binding', () => {
  const source = basic(
    'OBJECT {}',
    'rule OBJECT : MOVE {PLACED {}}\nrule PLACED * LAYOUT {TRI {s .2}}\nrule LAYOUT {FRAME {} 4*{rz 90 x .4} FRAME {}}',
  );
  const { view, backend, buffers } = compile(source);
  expect(new Set(buffers.bones)).toEqual(new Set([1]));
  view.seek(0.375);
  expectReference(posed(buffers, lastFrame(backend.state.renders)), reference(source, 0.375));
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R034] preserves existing uniform retention for static interleaved drawables', () => {
  const source = `${basic('VERTEX {} LINETO {x .5} VERTEX {x .4} VERTEX {y .3}')}\ncamerarule C\nrule C fps 1 {FRAME {z -3} FRAME {x .5}}`;
  const { view, backend } = compile(source);
  const evaluate = vi.spyOn(evaluator, 'evaluate');
  view.seek(0.375);
  expect(evaluate).not.toHaveBeenCalled();
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});
