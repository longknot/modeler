import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import * as evaluator from '../../../src/evaluator/index.js';
import * as geometry from '../../../src/geometry/index.js';
import { createModeler } from '../../../src/index.js';
import type { RenderFrame } from '../../../src/render/index.js';
import { bones, packScene, refit } from '../../../src/render/pathtracer/scene.js';
import { fakeBackend } from '../api/helpers.js';
import { withDynamicRoot } from './retained-helpers.js';
import { ManualScheduler, expectReference, posed, reference } from './retained-helpers.js';

const RIGID = readFileSync(
  new URL('../../fixtures/models/anim-rigid-groups.mdg', import.meta.url),
  'utf8',
);

const TRI = 'rule TRI {VERTEX {} VERTEX {x .4} VERTEX {y .3}}';

const TURN =
  'rule TURN fps 1 {POSE_KEY {} POSE_KEY {rz 90} POSE_KEY {rx 70 ry 45} POSE_KEY {}}\nrule POSE_KEY {FRAME {}}';

const source = (body: string, extra = '') =>
  `startshape S\nduration 3\nmaxiter 500\nrule S {${body}}\n${TRI}\n${TURN}\n${extra}`;

function compile(text: string) {
  const backend = fakeBackend();
  const scheduler = new ManualScheduler();
  const view = createModeler({ backend, scheduler });
  expect(view.compile(text)).toEqual({ ok: true, diagnostics: [] });
  const buffers = backend.state.uploads[0];
  if (!buffers) throw new Error('missing mesh');
  return { view, backend, scheduler, buffers };
}

function last(frames: readonly RenderFrame[]) {
  const f = frames.at(-1);
  if (!f) throw new Error('missing frame');
  return f;
}

afterEach(() => vi.restoreAllMocks());

it('[ANIM-R038] retains noncommuting parent/child motion, translated pivots, static geometry and beveled helpers', () => {
  const { view, backend, buffers } = compile(RIGID);
  expect(new Set(buffers.bones)).toEqual(new Set([0, 1, 2]));
  expect(buffers.bones.filter((n) => n === 1).length).toBeGreaterThan(36);
  const bind = buffers.positions.slice();
  for (const t of [0, 0.125, 0.375, 0.75, 1, 1.375, 2.25, 3.75, 4]) {
    view.seek(t);
    expectReference(posed(buffers, last(backend.state.renders)), reference(RIGID, t));
  }
  expect(backend.state.uploads).toHaveLength(1);
  expect(buffers.positions).toEqual(bind);
  view.dispose();
});

it('[ANIM-R038] shares many helper triangles per occurrence while independent instances retain their own pivots', () => {
  const text = source(
    'OBJECT {x -.6 s .7} OBJECT {x .6 rz 30 s 1.2}',
    'rule OBJECT : TURN {40*{y .01} TRI {}}',
  );
  const { view, backend, buffers } = compile(text);
  expect(new Set(buffers.bones)).toEqual(new Set([1, 2]));
  for (const t of [0.125, 0.5, 1.375, 2.75]) {
    view.seek(t);
    expectReference(posed(buffers, last(backend.state.renders)), reference(text, t));
  }
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R038] preserves independent child and sibling bindings and bakes static/indexed placement', () => {
  const text = source(
    'PARENT {rx 20 s .8}',
    `rule PARENT : TURN {TRI {} CHILD {x .7} SIBLING {y .5}}
rule CHILD : CHILD_TURN {PLACED {}}
rule SIBLING : OTHER {TRI {s .3}}
rule CHILD_TURN fps 1 {FRAME {} FRAME {ry 75} FRAME {rz 90}}
rule OTHER fps 1 {FRAME {} FRAME {rx 55} FRAME {ry -40}}
rule PLACED * LAYOUT {TRI {s .2}}
rule LAYOUT {FRAME {} 4*{rz 90 x .3} FRAME {}}`,
  );
  const a = compile(text);
  const b = compile(text.replace('ry 75', 'ry -25'));
  expect(new Set(a.buffers.bones)).toEqual(new Set([1, 2, 3]));
  a.view.seek(0.375);
  b.view.seek(0.375);
  const af = last(a.backend.state.renders);
  const bf = last(b.backend.state.renders);
  expect(af.bones?.[1]).toEqual(bf.bones?.[1]);
  expect(af.bones?.[2]).not.toEqual(bf.bones?.[2]);
  expect(af.bones?.[3]).toEqual(bf.bones?.[3]);
  expectReference(posed(a.buffers, af), reference(text, 0.375));
  expect(a.backend.state.uploads).toHaveLength(1);
  a.view.dispose();
  b.view.dispose();
});

it('[ANIM-R040] samples poses with no evaluator, geometry or mesh reads and preserves deterministic STL/PNG', async () => {
  const { view, backend, scheduler, buffers } = compile(RIGID);
  view.seek(0.375);
  const stl = view.exportSTL();
  const pose = last(backend.state.renders);
  view.seek(0);
  const evaluate = vi.spyOn(evaluator, 'evaluate');
  const record = vi.spyOn(evaluator, 'evaluateForAnimation');
  const build = vi.spyOn(geometry, 'buildGeometry');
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
  expect(last(backend.state.renders)).toEqual(pose);
  expect(evaluate).not.toHaveBeenCalled();
  expect(record).not.toHaveBeenCalled();
  expect(build).not.toHaveBeenCalled();
  Object.defineProperty(buffers, 'positions', { value: saved });
  expect(view.exportSTL()).toEqual(stl);
  const png = await view.exportPNG(2, 2);
  expect(png.type).toBe('image/png');
  expect(last(backend.state.renders)).toEqual(pose);
  view.seek(3.75);
  view.seek(0.375);
  expect(view.exportSTL()).toEqual(stl);
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R038] [ANIM-R039] keeps rigid group and full-pose leaf scaling distinct under one animated root', () => {
  const text = source('OBJECT {rz 30 rx 20 s .6}', 'rule OBJECT : TURN {TRI {} BALL {}}');
  const { view, backend, buffers } = compile(text);
  expect(new Set(buffers.bones)).toEqual(new Set([1]));
  view.seek(0.375);
  expectReference(posed(buffers, last(backend.state.renders)), reference(text, 0.375));
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R039] retains 31 rotating groups and falls back at 32 actual bindings', () => {
  for (const count of [31, 32]) {
    const text = source(`${count}*{x .01} OBJECT {}`, 'rule OBJECT : TURN {TRI {s .1}}');
    const { view, backend, buffers } = compile(count === 32 ? withDynamicRoot(text) : text);
    view.seek(0.375);
    if (count === 31) {
      expect(last(backend.state.renders).bones).toHaveLength(32);
      expect(backend.state.uploads).toHaveLength(1);
      expectReference(posed(buffers, last(backend.state.renders)), reference(text, 0.375));
    } else {
      expect(new Set(buffers.bones)).toEqual(new Set([0]));
      expect(backend.state.uploads.at(-1)).toEqual(reference(text, 0.375));
    }
    view.dispose();
  }
});

it.each(['FRAME {s 1.2}', 'FRAME {R .2}', 'FRAME {u .2}'])(
  '[ANIM-R039] checks all ancestor keys and preserves changing scale/attributes: %s',
  (middle) => {
    const text = source(
      'PARENT {}',
      `rule PARENT : UNSAFE {CHILD {}}\nrule CHILD : TURN {TRI {}}\nrule UNSAFE fps 1 {FRAME {} ${middle} FRAME {${middle.includes('s ') ? 's .8333333333333334' : middle.includes('R ') ? 'R -.2' : 'u -.2'}}}`,
    );
    const { view, backend, buffers } = compile(withDynamicRoot(text));
    expect(new Set(buffers.bones)).toEqual(new Set([0]));
    view.seek(0.375);
    expect(backend.state.uploads.at(-1)).toEqual(reference(text, 0.375));
    view.dispose();
  },
);

it('[ANIM-R039] preserves explicit dynamic, cancellation, reflected scale and quantized-bevel fallbacks', () => {
  for (const text of [
    source('OBJECT {}', 'rule OBJECT : TURN dynamic {TRI {}}'),
    source('OBJECT {}', 'rule OBJECT : TURN {TRI {x 10000000000000000 x -10000000000000000}}'),
    source('OBJECT {s -1}', 'rule OBJECT : TURN {TRI {}}'),
    RIGID.replace(' R .03 u .1', '').replace('segments 3', 'segments 3 edgecollapse true'),
  ]) {
    const { view, backend, buffers } = compile(withDynamicRoot(text));
    expect(new Set(buffers.bones)).toEqual(new Set([0]));
    view.seek(0.375);
    expect(backend.state.uploads.at(-1)).toEqual(reference(text, 0.375));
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
])('[ANIM-R038] retains rotated axial profiles, compound caps and bevels: %s', (profile) => {
  const text = source(
    'OBJECT {rx 23 rz 11 s .8}',
    `rule OBJECT : TURN {MOVETO {rx 17} LINETO(P) {z .3} ${profile.includes('BEVEL') ? '' : 'LINETO(P) {z .2}'}}\nrule P {${profile}}`,
  );
  const { view, backend, buffers } = compile(text);
  expect(new Set(buffers.bones)).toEqual(new Set([1]));
  for (const t of [0.125, 0.375, 0.875, 1.375, 2.75]) {
    view.seek(t);
    expectReference(posed(buffers, last(backend.state.renders)), reference(text, t));
  }
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R039] keeps cross-root paths and interleaved triples on the CPU under rotation', () => {
  for (const text of [
    source(
      'OBJECT {} OBJECT {x .5}',
      `rule OBJECT : TURN {LINETO(P) {z .3}}\nrule P {${OUTER} CAP}`,
    ),
    source('OBJECT {} VERTEX {x .4} VERTEX {y .3}', 'rule OBJECT : TURN {VERTEX {}}'),
    source(
      'OBJECT {}',
      'rule OBJECT : TURN {VERTEX {} LINETO(P) {z .3} VERTEX {x .4} VERTEX {y .3}}\nrule P {VERTEX {x .1} VERTEX {y .1}}',
    ),
  ]) {
    const { view, backend, buffers } = compile(withDynamicRoot(text));
    expect(new Set(buffers.bones)).toEqual(new Set([0]));
    view.seek(0.375);
    expect(backend.state.uploads.at(-1)).toEqual(reference(text, 0.375));
    view.dispose();
  }
});

it('[ANIM-R039] preserves animated size pruning and tangent-normal winding fallback', () => {
  const pruned = source(
    'OBJECT {}',
    'rule OBJECT : TURN : SHRINK {TRI {}}\nrule SHRINK fps 1 {FRAME {} FRAME {s .01}}',
  ).replace('maxiter 500', 'maxiter 500\nminsize .1');
  const tangent = source(
    'OBJECT {}',
    'rule OBJECT : TURN {MOVETO {} LINETO(P) {z 1}}\nrule P {VERTEX {x -.1 ry 90} VERTEX {x .1 ry 90}}',
  );
  for (const text of [pruned, tangent]) {
    const { view, backend, buffers } = compile(withDynamicRoot(text));
    expect(new Set(buffers.bones)).toEqual(new Set([0]));
    view.seek(1);
    expect(backend.state.uploads.at(-1)).toEqual(reference(text, 1));
    view.dispose();
  }
});

it('[ANIM-R040] preserves rotating material tables and recompile/failure lifecycle', () => {
  const backend = fakeBackend();
  const view = createModeler({
    backend: {
      ...backend,
      getCapabilities: () => ({
        contractVersion: 1,
        technology: 'custom',
        mode: 'custom',
        supportedFeatures: [],
        enabledFeatures: [],
        supportedMaterialModels: ['surface-v1'],
      }),
    },
  });
  const text = source(
    'OBJECT {}',
    'rule OBJECT : TURN {MATERIAL {glossiness .7} TRI {} MATERIAL {glossiness .2} TRI {z .1 R .2 u .4}}',
  );
  expect(view.compile(text).ok).toBe(true);
  const a = backend.state.uploads[0];
  if (!a) throw new Error('missing mesh');
  view.seek(0.375);
  const expected = reference(text, 0.375);
  expectReference(posed(a, last(backend.state.renders)), expected);
  expect(a.materials).toEqual(expected.materials);
  expect(a.materialIds).toEqual(expected.materialIds);
  expect(backend.state.uploads).toHaveLength(1);
  expect(view.compile(text.replace('glossiness .7', 'glossiness .4')).ok).toBe(true);
  expect(backend.state.uploads).toHaveLength(2);
  view.seek(0.375);
  expect(backend.state.uploads).toHaveLength(2);
  expect(view.compile('not a scene').ok).toBe(false);
  expect(() => view.exportSTL()).toThrow();
  view.dispose();
});

it('[ANIM-R040] refits path-tracer bounds for rigid poses without changing packed geometry or BVH topology', () => {
  const { view, backend, buffers } = compile(RIGID);
  const scene = packScene(buffers);
  const packed = scene.packed.slice();
  const indices = scene.bvh?.indices.slice();
  const initial = new Float32Array(refit(scene, bones(last(backend.state.renders)))).slice();
  view.seek(0.375);
  const pose = last(backend.state.renders);
  const bounds = new Float32Array(refit(scene, bones(pose)));
  const world = posed(buffers, pose);
  expect(bounds).not.toEqual(initial);
  for (let i = 0; i < world.positions.length; i += 4)
    for (let axis = 0; axis < 3; axis++) {
      expect(world.positions[i + axis]).toBeGreaterThanOrEqual(
        bounds[axis] ?? Number.POSITIVE_INFINITY,
      );
      expect(world.positions[i + axis]).toBeLessThanOrEqual(
        bounds[4 + axis] ?? Number.NEGATIVE_INFINITY,
      );
    }
  expect(scene.packed).toEqual(packed);
  expect(scene.bvh?.indices).toEqual(indices);
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R040] closes the authored rigid-motion cycle with exact initial poses and STL', () => {
  const { view, backend } = compile(RIGID);
  const initial = view.exportSTL();
  const pose = last(backend.state.renders).bones;
  view.seek(1.25);
  expect(view.exportSTL()).not.toEqual(initial);
  view.seek(4);
  expect(view.exportSTL()).toEqual(initial);
  expect(last(backend.state.renders).bones).toEqual(pose);
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R039] includes reassociation roundoff at the Float32 admission boundary', () => {
  // At .07152 the double-error term exhausts the absolute budget.
  // ANIM-R092 can still admit the rigid pose. Here we request explicit
  // dynamic playback for that size to verify the reference path.
  expect(8 * 2 ** -24 * (19.9 + 0.07152 + 1)).toBeLessThanOrEqual(1e-5);
  for (const size of [0.07151, 0.07152]) {
    const text = `startshape S\nduration 1\nrule S {OBJECT {x 19.9}}\nrule OBJECT : T {VERTEX {} VERTEX {x ${size}} VERTEX {y ${size}}}\nrule T fps 1 {FRAME {} FRAME {rz 90}}`;
    const { view, backend, buffers } = compile(size === 0.07151 ? text : withDynamicRoot(text));
    view.seek(0.4);
    if (size === 0.07151) {
      expect(new Set(buffers.bones)).toEqual(new Set([1]));
      expect(backend.state.uploads).toHaveLength(1);
      expectReference(posed(buffers, last(backend.state.renders)), reference(text, 0.4));
    } else {
      expect(new Set(buffers.bones)).toEqual(new Set([0]));
      expect(backend.state.uploads).toHaveLength(2);
      expect(backend.state.uploads.at(-1)).toEqual(reference(text, 0.4));
    }
    view.dispose();
  }
});

// An open meridian swept around its pole with a rounded chord length.
const pole = source(
  'DOME {}',
  `
rule DOME : TURN {
  MOVETO {x 1 rx -90}
  8*{} LINETO(ARC) {ry -22.5 z .76537 ry -22.5}
}
rule ARC {VERTEX {x -1 y -1 rz -90 ry 90} VERTEX {ry 90}}
`,
);
const relaxed = 'rigidchecks relaxed\n';

it.each(['', relaxed])(
  '[ANIM-R050] retains pole triangles and reuses their mesh on seek with mode %j',
  (mode) => {
    const { view, backend, buffers } = compile(mode + pole);
    expect(new Set(buffers.bones)).toEqual(new Set([1]));
    expect(buffers.positions.every(Number.isFinite)).toBe(true);
    expect(buffers.normals.every(Number.isFinite)).toBe(true);
    const pose = (t: number) => {
      view.seek(t);
      return last(backend.state.renders).bones?.[1]?.slice();
    };
    const first = pose(0.25);
    expect(pose(1)).not.toEqual(first);
    expect(pose(0.25)).toEqual(first);
    expect(backend.state.uploads).toHaveLength(1);
    expect(view.compile(`rigidchecks strict\n${pole}`)).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'ANIM-E005' }],
    });
    expect(view.compile(pole).ok).toBe(true);
    view.dispose();
  },
);

it.each(['', relaxed])(
  '[ANIM-R050] keeps a pole rigid beside dynamic geometry with mode %j',
  (mode) => {
    const uploadParts = vi.fn();
    const view = createModeler({ backend: { ...fakeBackend(), uploadParts } });
    const mixed = `${pole.replace('DOME {}', 'DOME {} OTHER {}')}\nrule OTHER : TURN dynamic {TRI {}}`;
    expect(view.compile(mode + mixed).ok).toBe(true);
    view.seek(1);
    expect(uploadParts).toHaveBeenCalledTimes(2);
    expect(uploadParts.mock.calls[1]?.[0][0]).toBe(uploadParts.mock.calls[0]?.[0][0]);
    expect(uploadParts.mock.calls[0]?.[0][0].bones[0]).toBe(1);
    view.dispose();
  },
);

it.each(['', relaxed])(
  '[ANIM-R050] still rejects unsafe sweep steps, split triangles, aggregate precision loss and excess bones with mode %j',
  (mode) => {
    const view = createModeler({ backend: fakeBackend() });
    for (const scene of [
      pole.replace('.76537', '.000001'),
      source('OBJECT {} VERTEX {x .4} VERTEX {y .3}', 'rule OBJECT : TURN {VERTEX {}}'),
      pole.replace('DOME {}', 'DOME {x 1000000}'),
      source('32*{x .01} OBJECT {}', 'rule OBJECT : TURN {TRI {}}'),
    ]) {
      expect(view.compile(mode + scene)).toMatchObject({
        ok: false,
        diagnostics: [{ code: 'ANIM-E005' }],
      });
    }
    view.dispose();
  },
);
