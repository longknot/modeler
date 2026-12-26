import { afterEach, expect, it, vi } from 'vitest';
import * as program from '../../../src/animation/program.js';
import { createModeler } from '../../../src/index.js';
import { ManualScheduler } from '../animation/retained-helpers.js';
import { TRIANGLE_SOURCE, expectModelerError, fakeBackend } from './helpers.js';

const live = `startshape S
duration 2
fps 1
param live float X = 0 [-10,10]
param live float Y = 0 [-10,10]
camerarule EYE
rule EYE { FRAME { x $X z -6 } }
rule S : MOVE { ARM { y $Y } }
rule ARM { VERTEX {} VERTEX { x 1 } VERTEX { y 1 } }
rule MOVE { FRAME {} FRAME { y 2 } }`;

afterEach(() => {
  vi.restoreAllMocks();
});

it('[API-R054] coalesces nested redraws and final uploads', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  view.beginUpdate();
  expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);
  view.batch(() => {
    view.resize(600, 400);
    view.orbit(10, -5);
    view.zoom(1);
    view.pan(1, 2);
    view.setFov(75);
  });
  expect(backend.state.calls).toEqual(['resize']);
  expect(view.getCamera().fov).toBeCloseTo((75 * Math.PI) / 180);
  view.endUpdate();
  expect(backend.state.calls).toEqual(['resize', 'upload', 'render']);
  view.batch(() => {});
  expect(backend.state.renders).toHaveLength(1);
  view.resetCamera();
  expect(backend.state.calls.slice(3)).toEqual(['render']);
});

it('[API-R055] balances callback scopes and preserves exceptions', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  view.compile(TRIANGLE_SOURCE);
  const marker = new Error('test');
  expect(() =>
    view.batch(() => {
      view.orbit(4, 0);
      throw marker;
    }),
  ).toThrow(marker);
  expect(backend.state.renders).toHaveLength(2);
  expect(view.batch(() => view.batch(() => 42))).toBe(42);
  expectModelerError(() => view.endUpdate(), 'API-E004');
  expectModelerError(() => view.batch(null as never), 'API-E004');
  view.zoom(1);
  expect(backend.state.renders).toHaveLength(3);
  view.batch(() => {
    view.zoom(1);
    view.dispose();
  });
  expect(backend.state.renders).toHaveLength(3);
  expectModelerError(() => view.beginUpdate(), 'API-E001');
  expectModelerError(() => view.endUpdate(), 'API-E001');
  expectModelerError(() => view.batch(null as never), 'API-E001');
});

it('[API-R056] shares a retained sample across live changes and seeks', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  const control = fakeBackend();
  const reference = createModeler({ backend: control });
  for (const v of [view, reference]) expect(v.compile(live)).toEqual({ ok: true, diagnostics: [] });
  reference.setLiveParams({ X: 2, Y: 4 });
  reference.seek(1);
  const sample = vi.spyOn(program, 'samplePrograms');
  const progress: number[] = [];
  view.onProgress((t) => progress.push(t));
  view.batch(() => {
    view.setLiveParams({ X: 2 });
    view.setLiveParams({ Y: 4 });
    expectModelerError(() => view.setLiveParams({ X: 99 }), 'API-E004');
    view.seek(1);
    expect(view.getLiveParams()).toEqual({ X: 2, Y: 4 });
    expect(view.getParamValues()).toEqual({ X: 2, Y: 4 });
    expect(progress).toEqual([1]);
    expect(sample).toHaveBeenCalledTimes(1);
    expect(backend.state.renders).toHaveLength(1);
  });
  expect(sample).toHaveBeenCalledTimes(1);
  expect(backend.state.renders).toHaveLength(2);
  expect(backend.state.renders.at(-1)).toEqual(control.state.renders.at(-1));
  expect(backend.state.uploads).toHaveLength(1);
  view.batch(() => {
    view.seek(1);
    view.setLiveParams({});
  });
  expect(sample).toHaveBeenCalledTimes(1);
  expect(backend.state.renders).toHaveLength(2);
});

it('[API-R056] reads current geometry and invalidates a sampled pose after another edit', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(live).ok).toBe(true);
  const sample = vi.spyOn(program, 'samplePrograms');
  view.batch(() => {
    view.setLiveParams({ Y: 1 });
    const first = view.getGeometry();
    view.exportSTL();
    expect(sample).toHaveBeenCalledTimes(1);
    view.setLiveParams({ Y: 3 });
    expect(view.getGeometry().positions[1]).toBeCloseTo(Number(first.positions[1]) + 2);
    expect(backend.state.renders).toHaveLength(1);
  });
  expect(sample).toHaveBeenCalledTimes(2);
  expect(backend.state.renders).toHaveLength(2);
});

it('[API-R054] retains timeline ordering and uploads only the final dynamic mesh', () => {
  const scheduler = new ManualScheduler();
  const backend = fakeBackend();
  const view = createModeler({ backend, scheduler });
  expect(
    view.compile(`startshape S
duration 1
fps 10
maxiter 10
rule S : PATH dynamic { VERTEX }
rule PATH { 2/2*{x 1} FRAME{} }`).ok,
  ).toBe(true);
  view.batch(() => {
    view.play();
    scheduler.advance(50);
    scheduler.advance(50);
    view.pause();
    expect(backend.state.uploads).toHaveLength(1);
  });
  expect(backend.state.uploads).toHaveLength(2);
  expect(backend.state.uploads.at(-1)?.positions[0]).toBeCloseTo(1);
  expect(backend.state.renders).toHaveLength(2);
});

it('[API-R054] discards stale work on failed compilation and defers unavailable uploads', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  view.batch(() => {
    view.compile(TRIANGLE_SOURCE);
    expect(view.compile('@').ok).toBe(false);
  });
  expect(backend.state.calls).toEqual([]);
  backend.setAvailable(false);
  view.batch(() => view.compile(TRIANGLE_SOURCE));
  expect(backend.state.calls).toEqual([]);
  backend.setAvailable(true);
  view.resetCamera();
  expect(backend.state.calls).toEqual(['upload', 'render']);
});

it('[API-R055] leaves depth balanced after a backend rejects the final redraw', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  view.compile(live);
  backend.setRenderError(new Error('flush'));
  expect(() => view.batch(() => view.setLiveParams({ X: 3 }))).toThrow('flush');
  expect(view.getLiveParams().X).toBe(3);
  backend.setRenderError(undefined);
  view.resetCamera();
  expect(backend.state.renders).toHaveLength(3);
});

it('[API-R054] keeps explicit PNG capture immediate and restores the current pose', async () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(live).ok).toBe(true);
  view.beginUpdate();
  view.setLiveParams({ X: 2 });
  await view.exportPNG(4, 2);
  expect(backend.state.captures).toEqual([[4, 2]]);
  expect(backend.state.renders).toHaveLength(2);
  expect(backend.state.renders.at(-1)?.cameraPosition?.[0]).toBeCloseTo(2);
  view.setLiveParams({ X: 4 });
  view.endUpdate();
  expect(backend.state.renders).toHaveLength(3);
  expect(backend.state.renders.at(-1)?.cameraPosition?.[0]).toBeCloseTo(4);
});

it('[API-R055] closes synchronously when the callback returns a promise', async () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  const result = Promise.resolve(7);
  const returned = view.batch(() => {
    view.compile(TRIANGLE_SOURCE);
    return result;
  });
  expect(returned).toBe(result);
  expect(backend.state.renders).toHaveLength(1);
  expect(await returned).toBe(7);
});

it('[API-R056] [ANIM-R063] rejects a missing connection at seek time without losing accepted edits', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  const scene = `startshape S
duration 1
param live float X = 0 [-10,10]
camerarule EYE
rule EYE {FRAME {x $X z -6}}
rule S : LINK { VERTEX {} VERTEX {x .1} VERTEX {y .1} }
rule A fps 1 spline {FRAME(0){x -1} FRAME(1){x 4}}
rule B fps 1 spline {FRAME(0){} FRAME(1){y 3}}
rule LINK * A : connect(B, 2) { FRAME {} }`;
  expect(view.compile(scene)).toEqual({ ok: true, diagnostics: [] });
  const progress: number[] = [];
  view.onProgress((t) => progress.push(t));
  view.batch(() => {
    view.setLiveParams({ X: 2 });
    expectModelerError(() => view.seek(1), 'ANIM-E008');
    expect(progress).toEqual([]);
  });
  expect(backend.state.renders.at(-1)?.time).toBe(0);
  expect(backend.state.renders.at(-1)?.cameraPosition?.[0]).toBeCloseTo(2);
  view.batch(() => {
    view.seek(0.1);
    expectModelerError(() => view.seek(1), 'ANIM-E008');
    view.seek(0.2);
  });
  expect(progress).toEqual([0.1, 0.2]);
  expect(backend.state.renders).toHaveLength(3);
  expect(backend.state.renders.at(-1)?.time).toBe(0.2);
});
