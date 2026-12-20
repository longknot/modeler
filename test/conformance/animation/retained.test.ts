import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withDynamicRoot } from './retained-helpers.js';

import { createMulberry32 } from '../../../src/api/rng.js';
import { createDefaultCamera, sceneCameraFrame } from '../../../src/camera/index.js';
import * as evaluator from '../../../src/evaluator/index.js';
import { EvaluationRecording } from '../../../src/evaluator/recording.js';
import { exportSTL } from '../../../src/export/index.js';
import * as geometry from '../../../src/geometry/index.js';
import { RenderError, createModeler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';
import {
  ManualScheduler,
  SOLAR,
  UNIFORM,
  expectReference,
  posed,
  reference,
  scene,
} from './retained-helpers.js';

afterEach(() => vi.restoreAllMocks());

function compile(source: string) {
  const backend = fakeBackend();
  const scheduler = new ManualScheduler();
  const view = createModeler({ backend, scheduler });
  expect(view.compile(source)).toEqual({ ok: true, diagnostics: [] });
  const buffers = backend.state.uploads[0];
  if (buffers === undefined) throw new Error('missing compile upload');
  return { view, backend, scheduler, buffers };
}

describe('retained animation', () => {
  it('[ANIM-R011] [ANIM-R027] [EVAL-R026] replays an attached camera offset after sampling a continued path', () => {
    const source = String.raw`startshape SCENE
duration 2
fps 1
camerarule RIDE
rule SCENE { BALL {} }
rule COURSE { STEP {} \ STEP {} \ STEP {} }
rule STEP { FRAME { z 1 ry 45 } }
rule RIDE : COURSE { FRAME { x .3 z -.4 rx 15 } }`;
    const definition = scene(source);
    const samples = [0, 0.5, 2, 1, 0.5, 0].map((t) => {
      const oracle = evaluator.evaluate(definition, { seed: 0, t, rng: createMulberry32() });
      if (!oracle.ok || !oracle.stream.camera) throw new Error('Missing reference camera');
      return { t, ...sceneCameraFrame(oracle.stream.camera, createDefaultCamera(), 1) };
    });
    const { view, backend } = compile(source);
    const freeze = vi.spyOn(EvaluationRecording.prototype, 'freeze');
    const build = vi.spyOn(geometry, 'buildGeometry');
    for (const sample of samples) {
      view.seek(sample.t);
      const frame = backend.state.renders.at(-1);
      expect(frame?.cameraPosition).toEqual(sample.cameraPosition);
      expect(frame?.viewProjection).toEqual(sample.viewProjection);
    }
    expect(backend.state.uploads).toHaveLength(1);
    expect(freeze).not.toHaveBeenCalled();
    expect(build).not.toHaveBeenCalled();
    view.dispose();
  });

  it('[ANIM-R010] [ANIM-R011] [ANIM-R027] retains geometry and samples auxiliary tracks without expansion or scanning', () => {
    const { view, backend, buffers } = compile(UNIFORM);
    const evaluate = vi.spyOn(evaluator, 'evaluate');
    const record = vi.spyOn(evaluator, 'evaluateForAnimation');
    const freeze = vi.spyOn(EvaluationRecording.prototype, 'freeze');
    const build = vi.spyOn(geometry, 'buildGeometry');
    const stringify = vi.spyOn(JSON, 'stringify');
    const positions = buffers.positions;
    Object.defineProperty(buffers, 'positions', {
      get() {
        throw new Error('unexpected mesh read');
      },
    });
    view.seek(0.25);
    expect(backend.state.uploads).toHaveLength(1);
    expect(backend.state.renders.at(-1)?.cameraPosition).toEqual([0.5, 0, -10]);
    expect(backend.state.renders.at(-1)?.lights?.[0]?.position).toEqual([0, 0.5, 0]);
    expect(evaluate).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
    expect(freeze).not.toHaveBeenCalled();
    expect(build).not.toHaveBeenCalled();
    expect(stringify).not.toHaveBeenCalled();
    Object.defineProperty(buffers, 'positions', { value: positions });
    view.dispose();
  });

  it('[ANIM-R012] [ANIM-R013] [ANIM-R014] [ANIM-R015] matches a nested solar hierarchy between keys with independent spin', () => {
    const { view, backend, buffers } = compile(SOLAR);
    expect(new Set(buffers.bones).size).toBe(5);
    const bind = buffers.positions.slice();
    for (const t of [0, 0.125, 0.5, 1.375, 3.25, 4]) {
      const oracle = reference(SOLAR, t);
      view.seek(t);
      const frame = backend.state.renders.at(-1);
      if (frame === undefined) throw new Error('no pose');
      expectReference(posed(buffers, frame), oracle);
    }
    expect(backend.state.uploads).toHaveLength(1);
    expect(buffers.positions).toEqual(bind);
    const other = compile(SOLAR.replace('rule A_SPIN : SPIN', 'rule A_SPIN : ORBIT_B'));
    view.seek(0.75);
    other.view.seek(0.75);
    const original = backend.state.renders.at(-1)?.bones;
    const changed = other.backend.state.renders.at(-1)?.bones;
    expect(changed?.[1]).not.toEqual(original?.[1]);
    expect(changed?.[2]).toEqual(original?.[2]);
    other.view.dispose();
    view.dispose();
  });

  it('[ANIM-R014] performs no evaluator mesh key or upload work during bone playback', () => {
    const { view, backend, scheduler } = compile(SOLAR);
    const evaluate = vi.spyOn(evaluator, 'evaluate');
    const build = vi.spyOn(geometry, 'buildGeometry');
    const stringify = vi.spyOn(JSON, 'stringify');
    view.play();
    scheduler.advance(375);
    view.pause();
    expect(evaluate).not.toHaveBeenCalled();
    expect(build).not.toHaveBeenCalled();
    expect(stringify).not.toHaveBeenCalled();
    expect(backend.state.uploads).toHaveLength(1);
    view.dispose();
  });

  it('[ANIM-R016] keeps iteration-indexed attachments static', () => {
    const source = SOLAR.replace('rule PLANET_A : ORBIT_A', 'rule PLANET_A * ORBIT_A : SPIN');
    const { view, backend, buffers } = compile(source);
    view.seek(0.25);
    const frame = backend.state.renders.at(-1);
    if (frame === undefined) throw new Error('no pose');
    expectReference(posed(buffers, frame), reference(source, 0.25));
    expect(backend.state.uploads).toHaveLength(1);
    view.dispose();
  });

  it('[ANIM-R017] falls back for animated minsize pruning without freezing branches', () => {
    const source = `${SOLAR.replace('rule PLANET_A : ORBIT_A', 'rule PLANET_A : SHRINK')}\nrule SHRINK { FRAME {} FRAME { s 0.01 } }\n`;
    const model = source.replace('duration 4', 'duration 4\nminsize 0.1');
    const { view, backend } = compile(withDynamicRoot(model));
    view.seek(1);
    expect(backend.state.uploads.at(-1)).toEqual(reference(model, 1));
    expect(backend.state.uploads).toHaveLength(2);
    view.dispose();
  });

  it('[ANIM-R018] counts actual render groups and falls back above 31 animated groups', () => {
    for (const count of [31, 32]) {
      const source = SOLAR.replace(
        /rule SCENE \{[\s\S]*?\n\}/,
        `rule SCENE { ${count}*{x 0.01} A_SPIN {} }`,
      );
      const { view, backend, buffers } = compile(count === 32 ? withDynamicRoot(source) : source);
      view.seek(0.25);
      if (count === 31) {
        expect(backend.state.renders.at(-1)?.bones).toHaveLength(32);
        expect(backend.state.uploads).toHaveLength(1);
      } else {
        expect(backend.state.uploads.at(-1)).toEqual(reference(source, 0.25));
        expect(new Set(buffers.bones)).toEqual(new Set([0]));
      }
      view.dispose();
    }
  });

  it.each(['default', 'named'] as const)(
    '[ANIM-R019] retains %s CPU profile deformation and deterministic full-cycle export',
    (mode) => {
      const original = readFileSync(
        new URL('../../fixtures/models/anim-profile-breathing.mdg', import.meta.url),
        'utf8',
      );
      const source =
        mode === 'default'
          ? original
          : original.replace('linerule PROFILE', '').replace('LINETO {', 'LINETO(PROFILE) {');
      const { view, backend } = compile(source);
      const first = view.exportSTL();
      view.seek(2);
      expect(view.exportSTL()).not.toEqual(first);
      expect(backend.state.uploads.at(-1)).toEqual(reference(source, 2));
      view.seek(4);
      expect(view.exportSTL()).toEqual(first);
      view.dispose();
    },
  );

  it('[ANIM-R020] preserves seeded selector and auxiliary pass isolation', () => {
    const source = `${SOLAR}\nrule SPIN 2 fps 2 { FRAME { ry 20 } FRAME { ry 30 } }\n`;
    const { view, backend, buffers } = compile(source);
    for (const t of [0.2, 0.8]) {
      view.seek(t);
      const frame = backend.state.renders.at(-1);
      if (frame === undefined) throw new Error('no pose');
      expectReference(posed(buffers, frame), reference(source, t));
    }
    view.dispose();
  });

  it('[ANIM-R021] [ANIM-R022] reproduces seek playback and posed STL bytes without mutating bind arrays', () => {
    const { view, backend, scheduler, buffers } = compile(SOLAR);
    const bind = buffers.positions.slice();
    view.seek(0.375);
    const frame = backend.state.renders.at(-1);
    if (frame === undefined) throw new Error('no pose');
    const bytes = view.exportSTL();
    expect(bytes).toEqual(exportSTL(posed(buffers, frame)));
    view.seek(3);
    view.seek(0);
    view.play();
    scheduler.advance(375);
    view.pause();
    expect(backend.state.renders.at(-1)).toEqual(frame);
    expect(view.exportSTL()).toEqual(bytes);
    expect(buffers.positions).toEqual(bind);
    view.dispose();
  });

  it('[ANIM-R023] [API-R015] captures current posed geometry without uploading or advancing time', async () => {
    const { view, backend } = compile(SOLAR);
    view.seek(0.75);
    const frame = backend.state.renders.at(-1);
    backend.state.uploads.length = 0;
    const png = await view.exportPNG(2, 2);
    expect(png.type).toBe('image/png');
    expect(backend.state.uploads).toHaveLength(0);
    expect(backend.state.renders.at(-1)).toEqual(frame);
    view.dispose();
  });

  it('[ANIM-R024] defers the new upload after unavailable recompile and clears failed plans', async () => {
    const { view, backend, buffers } = compile(SOLAR);
    backend.setAvailable(false);
    expect(view.compile(SOLAR.replace('x 1.8', 'x 2.2')).ok).toBe(true);
    view.seek(0.5);
    backend.setAvailable(true);
    await view.exportPNG(2, 2);
    expect(backend.state.uploads).toHaveLength(2);
    expect(backend.state.uploads.at(-1)).not.toBe(buffers);
    expect(view.compile('not a scene').ok).toBe(false);
    expect(() => view.exportSTL()).toThrow();
    view.seek(1);
    view.dispose();
  });

  it('[ANIM-R024] [API-R013] [API-R014] retains the new CPU plan after recompile renderer failure', () => {
    const { view, backend, scheduler } = compile(SOLAR);
    view.play();
    scheduler.advance(375);
    const next = SOLAR.replace('x 1.8', 'x 2.2');
    const expected = compile(next);
    backend.setRenderError(new RenderError('RND-E003', 'device submission failed'));
    expect(() => view.compile(next)).toThrow(RenderError);
    expect(view.exportSTL()).toEqual(expected.view.exportSTL());
    backend.setRenderError(undefined);
    const rendered = backend.state.renders.length;
    scheduler.advance(500);
    expect(backend.state.renders).toHaveLength(rendered);
    view.seek(0.5);
    expected.view.seek(0.5);
    expect(view.exportSTL()).toEqual(expected.view.exportSTL());
    expected.view.dispose();
    view.dispose();
  });

  it('[ANIM-R018] uses one palette entry for a rigid leaf below forty logical scopes', () => {
    const chain = Array.from(
      { length: 40 },
      (_, i) =>
        `rule CONTROL_${i} : SPIN { ${i === 39 ? 'BODY { s 0.3 }' : `CONTROL_${i + 1} { x 0.01 }`} }`,
    ).join('\n');
    const source = `${SOLAR.replace(/rule SCENE \{[\s\S]*?\n\}/, 'rule SCENE { CONTROL_0 {} }')}\n${chain}`;
    const { view, backend } = compile(source);
    view.seek(0.25);
    expect(backend.state.renders.at(-1)?.bones).toHaveLength(2);
    expect(backend.state.uploads).toHaveLength(1);
    view.dispose();
  });

  it.each([
    ['negative retained scale', SOLAR.replace('A_SPIN { s 0.35 }', 'A_SPIN { s -0.35 }')],
    [
      'attributes',
      `${SOLAR.replace('rule A_SPIN : SPIN', 'rule A_SPIN : TINT')}\nrule TINT { FRAME {} FRAME { R 0.2 u 1 } }`,
    ],
    ['spatial selection', `selector A_POSITION hash\n${SOLAR}`],
    [
      'time-dependent track generation',
      `${SOLAR.replace('rule ORBIT_A fps 1', 'rule ORBIT_A : SHIFT fps 1')}\nrule SHIFT { FRAME {} FRAME { x 1 } }`,
    ],
  ])('[ANIM-R017] retains reference behavior for %s', (_name, source) => {
    const { view, backend } = compile(withDynamicRoot(source));
    view.seek(0.5);
    expect(backend.state.renders.at(-1)?.bones).toHaveLength(1);
    expect(backend.state.uploads.at(-1)).toEqual(reference(source, 0.5));
    view.dispose();
  });

  it('[ANIM-R017] preserves later look-at diagnostics', () => {
    const crossing = UNIFORM.replace('FRAME { x 2 }', 'FRAME { z 20 }');
    for (const source of [crossing]) {
      const { view } = compile(withDynamicRoot(source));
      expect(() => view.seek(0.5)).toThrow(expect.objectContaining({ code: 'CAM-E002' }));
      view.dispose();
    }
  });

  it('[ANIM-R015] falls back when local-coordinate cancellation exceeds pose precision tolerance', () => {
    const source = `startshape SCENE
fps 1
isosurface BODY {
  x 999 1001 6
  y -1 1 6
  z -1 1 6
  function { 0.7 - (x-1000)*(x-1000) - 2*y*y - 3*z*z }
}
rule SCENE : TURN { BODY { x -1000 } }
rule TURN { FRAME {} FRAME { rz 0.2 } }`;
    const { view, backend } = compile(withDynamicRoot(source));
    view.seek(0.5);
    expect(backend.state.renders.at(-1)?.bones).toHaveLength(1);
    expect(backend.state.uploads.at(-1)).toEqual(reference(source, 0.5));
    view.dispose();
  });

  it('[ANIM-R017] preserves coded errors at extreme finite seek times', () => {
    const source = `startshape SCENE
fps 1e-308
camerarule CAMERA
cameratarget TARGET
rule SCENE { LINETO { x 1 } }
rule CAMERA { FRAME { x 0.25 y -1 } FRAME {} FRAME { x -1 } }
rule TARGET { FRAME {} }`;
    const { view } = compile(withDynamicRoot(source));
    expect(() => view.seek(1.25e308)).toThrow(expect.objectContaining({ code: 'CAM-E002' }));
    view.dispose();
  });

  it('[ANIM-R011] [ANIM-R027] ignores unused target orientation when retaining a fixed look-at', () => {
    const source = UNIFORM.replace(
      'rule TARGET { FRAME {} }',
      'rule TARGET { FRAME {} FRAME { ry 360 } }',
    );
    const { view, backend } = compile(source);
    view.seek(0.5);
    expect(backend.state.uploads).toHaveLength(1);
    expect(backend.state.renders.at(-1)?.cameraPosition).toEqual([1, 0, -10]);
    view.dispose();
  });

  it('[ANIM-R017] includes auxiliary position roundoff in all-time look-at eligibility', () => {
    const source = `startshape SCENE
fps 1
camerarule CAMERA
cameratarget TARGET
rule SCENE { LINETO { x 1 } }
rule CAMERA { FRAME { x 10000000000000000 } FRAME { x 30000000000000000 } }
rule TARGET { FRAME { x 10000000000000004 } FRAME { x 30000000000000004 } }`;
    const { view } = compile(withDynamicRoot(source));
    const evaluate = vi.spyOn(evaluator, 'evaluateForAnimation');
    expect(() => view.seek(0.86779)).toThrow(expect.objectContaining({ code: 'CAM-E002' }));
    expect(evaluate).toHaveBeenCalledOnce();
    view.dispose();
  });

  it('[ANIM-R020] preserves independent RNG contexts across light geometry and traversal passes', () => {
    const source = `${SOLAR}\nevalmode bfs\nlightrule LIGHTS\nrule LIGHTS : SPIN { LIGHT { x 1 R 1 G 1 B 1 } }\nrule SPIN 2 fps 1 { FRAME { ry 20 } FRAME { ry 30 } }`;
    const { view, backend, buffers } = compile(source);
    const definition = scene(source);
    view.seek(0.3);
    const result = evaluator.evaluate(definition, { seed: 0, t: 0.3, rng: createMulberry32() });
    if (!result.ok) throw new Error('reference failed');
    const frame = backend.state.renders.at(-1);
    if (frame === undefined) throw new Error('missing frame');
    expect(frame.lights).toEqual(result.stream.lights);
    expectReference(posed(buffers, frame), reference(source, 0.3));
    expect(backend.state.uploads).toHaveLength(1);
    view.dispose();
  });
});

it('[ANIM-R035] [ANIM-R037] retains antipodal rotation keys as a valid stationary orientation', () => {
  const source = SOLAR.replace(
    /rule SPIN fps 2[^\n]*/,
    'rule SPIN fps 1 {FRAME {} FRAME {ry 360}}',
  );
  const backend = fakeBackend();
  const scheduler = new ManualScheduler();
  const view = createModeler({ backend, scheduler });
  expect(view.compile(source)).toEqual({ ok: true, diagnostics: [] });
  const buffers = backend.state.uploads[0];
  if (!buffers) throw new Error('missing mesh');
  for (const t of [0.125, 0.5, 0.75, 1, 2]) {
    view.seek(t);
    const pose = backend.state.renders.at(-1);
    if (!pose) throw new Error('missing pose');
    expectReference(posed(buffers, pose), reference(source, t));
  }
  expect(backend.state.uploads).toHaveLength(1);
  view.seek(0.375);
  const stl = view.exportSTL();
  view.seek(0);
  view.play();
  scheduler.advance(375);
  view.pause();
  expect(view.exportSTL()).toEqual(stl);
  view.dispose();
});
