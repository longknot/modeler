import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  cameraFrame,
  cameraPoseFrame,
  createDefaultCamera,
  lookAt,
  multiplyMat4,
  perspective,
  sceneCameraFrame,
} from '../../../src/camera/index.js';
import * as evaluator from '../../../src/evaluator/index.js';
import * as geometry from '../../../src/geometry/index.js';
import {
  type OrbitControlsOptions,
  attachOrbitControls,
  createModeler,
} from '../../../src/index.js';
import type { CameraPose } from '../../../src/ir/index.js';
import type { RenderFrame } from '../../../src/render/index.js';
import { ManualScheduler } from '../animation/retained-helpers.js';
import { fakeBackend } from '../api/helpers.js';
import { fakeCanvas, pointerEvent } from '../camera/helpers.js';

const SOURCE = `startshape SCENE
duration 2
fps 1
camerarule CAMERA
cameratarget TARGET
lightrule LIGHTS
rule SCENE { LINETO { x 1 } }
rule CAMERA { FRAME { x 2 y 3 z -8 } FRAME { x 1 } }
rule TARGET { FRAME { x 2 y 3 } FRAME { x 1 } }
rule LIGHTS { LIGHT { x 3 z 6 R 1 G 1 B 1 } }
`;
const POSE: CameraPose = { position: [2, 3, -8], orientation: [0, 0, 0, 1], target: [2, 3, 0] };

afterEach(() => vi.restoreAllMocks());

function model() {
  const backend = fakeBackend();
  const scheduler = new ManualScheduler();
  const view = createModeler({ backend, scheduler });
  expect(view.compile(SOURCE).ok).toBe(true);
  const frame = (): RenderFrame => {
    const value = backend.state.renders.at(-1);
    if (value === undefined) throw new Error('no submitted frame');
    return value;
  };
  return { view, backend, scheduler, frame };
}

function expectVector(actual: ArrayLike<number>, expected: ArrayLike<number>, digits = 10) {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < actual.length; i++) expect(actual[i]).toBeCloseTo(expected[i] ?? 0, digits);
}

function projected(matrix: Float32Array, point: readonly number[]): number[] {
  const clip = [0, 1, 2, 3].map((row) =>
    [0, 1, 2, 3].reduce(
      (sum, column) => sum + (matrix[column * 4 + row] ?? 0) * (point[column] ?? 1),
      0,
    ),
  );
  return clip.slice(0, 3).map((value) => value / (clip[3] ?? 1));
}

describe('scene camera interaction', () => {
  it('[CAM-R026] preserves neutral frames exactly and orbits around the authored target', () => {
    const host = createDefaultCamera();
    expect(sceneCameraFrame(POSE, host, 1)).toEqual(
      cameraPoseFrame(POSE, host.fov, 1, host.near, host.far),
    );
    const { view, frame } = model();
    view.orbit(0.5, 0);
    expectVector(frame().cameraPosition ?? [], [10, 3, 0]);
    expectVector(projected(frame().viewProjection, [2, 3, 0]).slice(0, 2), [0, 0], 6);
    view.dispose();
  });

  it('[CAM-R026] preserves roll and uses camera-local axes', () => {
    const host = { ...createDefaultCamera(), yaw: -Math.PI / 2 };
    const pose: CameraPose = {
      position: [0, 0, -8],
      target: [0, 0, 0],
      orientation: [0, 0, Math.SQRT1_2, Math.SQRT1_2],
    };
    const actual = sceneCameraFrame(pose, host, 1);
    expectVector(actual.cameraPosition, [0, 8, 0]);
    const expected = multiplyMat4(
      perspective(host.fov, 1, host.near, host.far),
      lookAt([0, 8, 0], [0, 0, 0], [-1, 0, 0]),
    );
    expectVector(actual.viewProjection, expected, 6);
  });

  it('[CAM-R026] uses the origin for a free pose without imposing look-at orientation', () => {
    const host = { ...createDefaultCamera(), yaw: -Math.PI / 2 };
    const actual = sceneCameraFrame({ position: [4, 0, -4], orientation: [0, 0, 0, 1] }, host, 1);
    expectVector(actual.cameraPosition, [4, 0, 4]);
    expectVector(projected(actual.viewProjection, [3, 0, 4]).slice(0, 2), [0, 0], 6);
    expect(Math.abs(projected(actual.viewProjection, [0, 0, 0])[0] ?? 0)).toBeGreaterThan(0.1);
  });

  it('[CAM-R026] matches the existing host orbit signs and yaw/pitch order', () => {
    const host = { ...createDefaultCamera(), yaw: -0.7, pitch: 0.4, distance: 7 };
    const authored: CameraPose = {
      position: [0, 0, 10],
      target: [0, 0, 0],
      orientation: [0, 1, 0, 0],
    };
    const actual = sceneCameraFrame(authored, host, 1);
    const expected = cameraFrame(host, 1);
    expectVector(actual.cameraPosition, expected.cameraPosition);
    expectVector(actual.viewProjection, expected.viewProjection, 6);
  });

  it('[CAM-R027] preserves offsets across animation seek compile and resize', () => {
    const { view, backend, scheduler, frame } = model();
    view.orbit(0.13, 0.07);
    view.zoom(0.2);
    const interaction = view.getCamera();
    view.seek(0.75);
    const sought = frame();
    view.seek(1.5);
    view.seek(0);
    view.play();
    scheduler.advance(750);
    view.pause();
    expect(frame()).toEqual(sought);
    view.resize(800, 800, 2);
    expect(frame()).toEqual(sought);
    expect(view.compile(SOURCE).ok).toBe(true);
    expect(view.getCamera()).toEqual(interaction);
    view.seek(0.75);
    expect(frame()).toEqual(sought);
    expect(backend.state.uploads).toHaveLength(2);
    view.dispose();
  });

  it('[CAM-R028] resets to the authored camera at current time while playback continues', () => {
    const { view, scheduler, frame } = model();
    const progress: number[] = [];
    view.onProgress((t) => progress.push(t));
    view.orbit(0.2, 0.1);
    view.zoom(0.2);
    view.play();
    scheduler.advance(500);
    const count = progress.length;
    view.resetCamera();
    expect(frame().cameraPosition).toEqual([2.5, 3, -8]);
    expect(view.getCamera()).toEqual(createDefaultCamera());
    expect(progress).toHaveLength(count);
    scheduler.advance(100);
    expectVector(frame().cameraPosition ?? [], [2.6, 3, -8]);
    view.dispose();
  });

  it('[CAM-R029] zooms relative to authored radius under existing distance limits', () => {
    const { view, frame } = model();
    view.zoom(Math.log(2));
    expectVector(frame().cameraPosition ?? [], [2, 3, -16]);
    expect(view.getCamera().distance).toBeCloseTo(20);
    view.zoom(-10000);
    expectVector(frame().cameraPosition ?? [], [2, 3, -0.08]);
    view.zoom(10000);
    expectVector(frame().cameraPosition ?? [], [2, 3, -8000]);
    view.dispose();
  });

  it('[CAM-R030] changes only camera frame inputs without mesh evaluation or uploads', () => {
    const { view, backend, frame } = model();
    const before = frame();
    const stl = view.exportSTL();
    const evaluate = vi.spyOn(evaluator, 'evaluate');
    const record = vi.spyOn(evaluator, 'evaluateForAnimation');
    const build = vi.spyOn(geometry, 'buildGeometry');
    const stringify = vi.spyOn(JSON, 'stringify');
    view.orbit(0.1, 0.05);
    view.zoom(0.2);
    expect(frame().cameraPosition).not.toEqual(before.cameraPosition);
    expect(frame().bones).toEqual(before.bones);
    expect(frame().lights).toEqual(before.lights);
    expect(view.exportSTL()).toEqual(stl);
    expect(backend.state.uploads).toHaveLength(1);
    expect(evaluate).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
    expect(build).not.toHaveBeenCalled();
    expect(stringify).not.toHaveBeenCalled();
    view.resetCamera();
    expect(frame()).toEqual(before);
    view.dispose();
  });

  it('[CAM-R031] captures the effective pose and output aspect without rolling back newer input', async () => {
    const { view, backend, frame } = model();
    view.orbit(0.2, 0.1);
    view.zoom(0.1);
    view.seek(0.5);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let captured: RenderFrame | undefined;
    backend.capturePixels = async (width, height) => {
      captured = frame();
      await gate;
      return new Uint8Array(width * height * 4);
    };
    const interaction = view.getCamera();
    const pending = view.exportPNG(4, 2);
    const snapshot = captured;
    expect(snapshot?.cameraPosition).not.toEqual([2.5, 3, -8]);
    const expected = sceneCameraFrame(
      { ...POSE, position: [2.5, 3, -8], target: [2.5, 3, 0] },
      interaction,
      2,
    );
    expect(snapshot?.viewProjection).toEqual(expected.viewProjection);
    view.orbit(0.1, 0);
    view.seek(1);
    const current = frame();
    release();
    expect((await pending).type).toBe('image/png');
    expect(frame()).toEqual(current);
    expect(captured).toBe(snapshot);
    expect(backend.state.uploads).toHaveLength(1);
    view.dispose();
  });

  it('[CAM-R032] connects pointer wheel and detach while preserving host state and lifecycle', () => {
    const { view, frame } = model();
    const canvas = fakeCanvas();
    const detach = attachOrbitControls(view, canvas as unknown as HTMLCanvasElement);
    canvas.dispatch('pointerdown', pointerEvent());
    canvas.dispatch('pointermove', pointerEvent({ clientX: 100, clientY: 60 }));
    canvas.dispatch('pointerup', pointerEvent());
    expect(view.getCamera().yaw).toBeCloseTo(-Math.PI / 8);
    expect(view.getCamera().pitch).toBeCloseTo(-Math.PI / 10);
    expect(frame().cameraPosition).not.toEqual(POSE.position);
    canvas.dispatch('wheel', { deltaY: 100, preventDefault() {} });
    const before = frame();
    const host = view.getCamera();
    view.orbit(Number.NaN, 0);
    view.zoom(Number.NaN);
    expect(view.getCamera()).toEqual(host);
    expect(frame()).toEqual(before);
    detach();
    detach();
    canvas.dispatch('pointerdown', pointerEvent());
    canvas.dispatch('pointermove', pointerEvent({ clientX: 500 }));
    expect(frame()).toEqual(before);
    view.dispose();
    expect(() => view.orbit(0.1, 0)).toThrow(expect.objectContaining({ code: 'API-E001' }));
  });

  it('[CAM-R033] reverses vertical pointer input only when requested', () => {
    for (const invertY of [false, true]) {
      const { view, frame } = model();
      const canvas = fakeCanvas();
      const detach = attachOrbitControls(view, canvas as unknown as HTMLCanvasElement, { invertY });
      canvas.dispatch('pointerdown', pointerEvent());
      canvas.dispatch('pointermove', pointerEvent({ clientX: 100, clientY: 60 }));
      expect(view.getCamera().yaw).toBeCloseTo(-Math.PI / 8);
      expect(view.getCamera().pitch).toBeCloseTo(((invertY ? 1 : -1) * Math.PI) / 10);
      expect(((frame().cameraPosition?.[1] ?? 3) - 3) * (invertY ? 1 : -1)).toBeGreaterThan(0);
      detach();
      view.dispose();
    }
  });

  it('[CAM-R033] defaults invalid or omitted invertY preferences to the original mapping', () => {
    for (const options of [{}, { invertY: 'true' }, { invertY: 1 }, { invertY: null }]) {
      const { view } = model();
      const canvas = fakeCanvas();
      const detach = attachOrbitControls(
        view,
        canvas as unknown as HTMLCanvasElement,
        options as unknown as OrbitControlsOptions,
      );
      canvas.dispatch('pointerdown', pointerEvent());
      canvas.dispatch('pointermove', pointerEvent({ clientY: 60 }));
      expect(view.getCamera().pitch).toBeCloseTo(-Math.PI / 10);
      detach();
      view.dispose();
    }
  });

  it('[CAM-R026] preserves typed diagnostics for invalid pivot or derived camera', () => {
    const host = createDefaultCamera();
    expect(() => sceneCameraFrame({ ...POSE, target: [Number.NaN, 0, 0] }, host, 1)).toThrow(
      expect.objectContaining({ code: 'CAM-E002' }),
    );
    expect(() =>
      sceneCameraFrame(
        { position: [1e308, 0, 0], orientation: [0, 0, 0, 1] },
        { ...host, distance: 10000 },
        1,
      ),
    ).toThrow(expect.objectContaining({ code: 'CAM-E002' }));
  });
});
