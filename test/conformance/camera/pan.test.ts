import { expect, it, vi } from 'vitest';
import {
  cameraFrame,
  copyCamera,
  createDefaultCamera,
  sceneCameraFrame,
} from '../../../src/camera/index.js';
import { type CameraView, attachOrbitControls, createModeler } from '../../../src/index.js';
import { TRIANGLE_SOURCE, fakeBackend } from '../api/helpers.js';
import { fakeCanvas, pointerEvent } from './helpers.js';
const authored = `startshape S
camerarule C
cameratarget T
rule S { LINETO {x 1} }
rule C { FRAME {x 4 y 3 z 7 rz 37} FRAME {x 2} }
rule T { FRAME {} FRAME {x 2} }
`;
function model(source = TRIANGLE_SOURCE) {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(source).ok).toBe(true);
  const frame = () => {
    const f = backend.state.renders.at(-1);
    if (!f) throw Error('Missing frame');
    return f;
  };
  return { view, backend, frame };
}
function projected(m: Float32Array) {
  return [(m[12] as number) / (m[15] as number), (m[13] as number) / (m[15] as number)];
}
for (const source of [TRIANGLE_SOURCE, authored])
  it('[CAM-R038] pan follows screen pixels after roll/orbit/poles/zoom with aspect correction', () => {
    const { view, frame } = model(source);
    try {
      view.resize(800, 400);
      view.orbit(0.27, 1.2);
      view.zoom(-0.4);
      const before = projected(frame().viewProjection);
      const state = view.getCamera();
      view.pan(0.12, 0.08);
      const after = projected(frame().viewProjection);
      expect((after[0] as number) - (before[0] as number)).toBeCloseTo(0.24, 5);
      expect((after[1] as number) - (before[1] as number)).toBeCloseTo(-0.16, 5);
      expect(view.getCamera().rotation).toEqual(state.rotation);
      expect(view.getCamera().distance).toBe(state.distance);
      const pan = view.getCamera().pan;
      view.orbit(0.1, 0.2);
      view.zoom(0.3);
      expect(view.getCamera().pan).toEqual(pan);
    } finally {
      view.dispose();
    }
  });
it('[CAM-R038] scales with zoom and ignores invalid or overflowing displacement atomically', () => {
  const { view } = model();
  try {
    view.pan(0.1, 0);
    const first = view.getCamera().pan?.[0] as number;
    view.resetCamera();
    view.zoom(Math.log(2));
    view.pan(0.1, 0);
    expect(view.getCamera().pan?.[0]).toBeCloseTo(first * 2, 8);
    const state = view.getCamera();
    for (const [x, y] of [
      [Number.NaN, 0.1],
      [0.1, Number.POSITIVE_INFINITY],
      [Number.MAX_VALUE, Number.MAX_VALUE],
    ]) {
      view.pan(x as number, y as number);
      expect(view.getCamera()).toEqual(state);
    }
  } finally {
    view.dispose();
  }
  const zero = model('startshape S\ncamerarule C\nrule S {LINETO {x 1}}\nrule C {FRAME {}}');
  try {
    zero.view.pan(0.1, 0.1);
    expect(zero.view.getCamera().pan ?? [0, 0, 0]).toEqual([0, 0, 0]);
  } finally {
    zero.view.dispose();
  }
});
it('[CAM-R038] retains finite large offsets when adding an orthogonal pan', () => {
  const { view } = model();
  try {
    view.pan(1.5e307, 0);
    const x = view.getCamera().pan?.[0];
    expect(Number.isFinite(x)).toBe(true);
    view.pan(0, 0.1);
    expect(view.getCamera().pan?.[0]).toBe(x);
    expect(view.getCamera().pan?.[1]).toBeGreaterThan(0);
  } finally {
    view.dispose();
  }
});
it('[CAM-R039] snapshots pan independently and preserves it through seek/compile/capture; reset clears it', async () => {
  const { view, backend, frame } = model(authored);
  try {
    const initial = frame();
    const stl = view.exportSTL();
    const uploads = backend.state.uploads.length;
    view.pan(0.1, -0.1);
    const panned = frame();
    expect(panned).not.toEqual(initial);
    expect(backend.state.uploads.length).toBe(uploads);
    expect(view.exportSTL()).toEqual(stl);
    const state = view.getCamera();
    const snapshot = view.getCamera();
    if (snapshot.pan) Object.assign(snapshot.pan, { 0: 999 });
    expect(view.getCamera()).toEqual(state);
    view.seek(1);
    expect(view.getCamera()).toEqual(state);
    view.seek(0);
    expect(frame()).toEqual(panned);
    view.resize(200, 200);
    await view.exportPNG(16, 16);
    expect(view.getCamera()).toEqual(state);
    expect(frame()).toEqual(panned);
    expect(view.compile(authored).ok).toBe(true);
    expect(view.getCamera()).toEqual(state);
    view.resetCamera();
    expect(view.getCamera().pan).toBeUndefined();
    expect(frame()).toEqual(initial);
  } finally {
    view.dispose();
  }
  expect(() => view.pan(0.1, 0.1)).toThrowError(expect.objectContaining({ code: 'API-E001' }));
});
it('[CAM-R039] validates stored pan tuples and keeps independent default snapshots', () => {
  for (const pan of [[1, 2], new Array(3), [Number.NaN, 0, 0], [0, 0, Number.POSITIVE_INFINITY]]) {
    const camera = { ...createDefaultCamera(), pan } as unknown as CameraView;
    for (const action of [
      () => copyCamera(camera),
      () => cameraFrame(camera, 1),
      () => sceneCameraFrame({ position: [0, 0, 10], orientation: [0, 1, 0, 0] }, camera, 1),
    ])
      expect(action).toThrowError(expect.objectContaining({ code: 'CAM-E002' }));
  }
  expect(copyCamera(createDefaultCamera())).not.toHaveProperty('pan');
});
it('[CAM-R040] routes captured right drags to pan with CSS sizing, ignores invertY, and removes contextmenu on detach', () => {
  const { view } = model();
  view.resize(800, 400);
  const canvas = fakeCanvas(1600, 800);
  canvas.clientWidth = 800;
  canvas.clientHeight = 400;
  const detach = attachOrbitControls(view, canvas as unknown as HTMLCanvasElement, {
    invertY: true,
  });
  const preventDefault = vi.fn();
  canvas.dispatch('contextmenu', { preventDefault });
  expect(preventDefault).toHaveBeenCalledOnce();
  canvas.dispatch('pointerdown', pointerEvent({ button: 2, clientX: 10, clientY: 20 }));
  canvas.dispatch('pointerup', pointerEvent({ pointerId: 99 }));
  canvas.dispatch('pointermove', pointerEvent({ clientX: 90, clientY: 60 }));
  expect(view.getCamera().rotation).toBeUndefined();
  expect(view.getCamera().pan?.[0]).toBeLessThan(0);
  expect(view.getCamera().pan?.[1]).toBeGreaterThan(0);
  const panned = projected(cameraFrame(view.getCamera(), 2).viewProjection);
  expect(panned[0]).toBeCloseTo(0.2, 5);
  expect(panned[1]).toBeCloseTo(-0.2, 5);
  canvas.dispatch('pointercancel', pointerEvent());
  const state = view.getCamera();
  canvas.dispatch('pointermove', pointerEvent({ clientX: 200, clientY: 200 }));
  expect(view.getCamera()).toEqual(state);
  detach();
  expect(canvas.listenerCount('contextmenu')).toBe(0);
  expect(canvas.released).toContain(1);
  view.dispose();
});
it('[CAM-R040] recovers from nonfinite coordinates and capture failures and ignores middle button', () => {
  const { view } = model();
  const canvas = fakeCanvas();
  const detach = attachOrbitControls(view, canvas as unknown as HTMLCanvasElement);
  canvas.dispatch('pointerdown', pointerEvent({ button: 2, clientX: Number.NaN }));
  expect(canvas.captured).toHaveLength(0);
  canvas.dispatch('pointerdown', pointerEvent({ button: 1 }));
  expect(canvas.captured).toHaveLength(0);
  const capture = canvas.setPointerCapture;
  canvas.setPointerCapture = () => {
    throw Error('capture failed');
  };
  canvas.dispatch('pointerdown', pointerEvent({ button: 2 }));
  canvas.setPointerCapture = capture;
  canvas.dispatch('pointerdown', pointerEvent({ button: 2 }));
  canvas.dispatch('pointermove', pointerEvent({ clientX: Number.NaN }));
  canvas.dispatch('pointermove', pointerEvent({ clientX: 80 }));
  expect(view.getCamera().pan?.[0]).toBeLessThan(0);
  canvas.dispatch('lostpointercapture', pointerEvent());
  detach();
  view.dispose();
});
