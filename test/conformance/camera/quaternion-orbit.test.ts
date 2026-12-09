import { describe, expect, it } from 'vitest';

import {
  cameraFrame,
  createDefaultCamera,
  eyePosition,
  orbitCamera,
  sceneCameraFrame,
} from '../../../src/camera/index.js';
import type { CameraView } from '../../../src/camera/index.js';
import { createModeler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';

const HOST = 'startshape SCENE\nrule SCENE { LINETO { x 1 } }';
const SCENE = `${HOST}\ncamerarule CAMERA\ncameratarget TARGET\nrule CAMERA { FRAME { x 2 y 3 z -8 } }\nrule TARGET { FRAME { x 2 y 3 } }`;
const POSE = {
  position: [2, 3, -8] as const,
  orientation: [0, 0, 0, 1] as const,
  target: [2, 3, 0] as const,
};

function model(source: string) {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(source).ok).toBe(true);
  const frame = () => {
    const value = backend.state.renders.at(-1);
    if (value === undefined) throw new Error('no frame');
    return value;
  };
  return { view, backend, frame };
}

function close(actual: ArrayLike<number>, expected: ArrayLike<number>, digits = 10) {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < actual.length; i++) expect(actual[i]).toBeCloseTo(expected[i] ?? 0, digits);
}

describe('unrestricted current-view quaternion orbit', () => {
  it.each([HOST, SCENE])(
    '[CAM-R034] composes noncommuting drags in current camera axes',
    (source) => {
      const a = model(source);
      const b = model(source);
      a.view.orbit(0, 0.5);
      a.view.orbit(0.5, 0);
      b.view.orbit(0.5, 0);
      b.view.orbit(0, 0.5);
      close(a.frame().cameraPosition ?? [], source === HOST ? [-10, 0, 0] : [10, 3, 0]);
      close(b.frame().cameraPosition ?? [], source === HOST ? [0, -10, 0] : [2, -5, 0]);
      expect(a.frame().viewProjection).not.toEqual(b.frame().viewProjection);
      // Counters can agree while the actual orientations differ.
      expect(a.view.getCamera().yaw).toBeCloseTo(b.view.getCamera().yaw);
      expect(a.view.getCamera().pitch).toBeCloseTo(b.view.getCamera().pitch);
      a.view.dispose();
      b.view.dispose();
    },
  );

  it.each([HOST, SCENE])(
    '[CAM-R035] crosses poles repeatedly without clamps or world-up flips',
    (source) => {
      const { view, frame } = model(source);
      const initial = frame();
      const center = source === HOST ? [0, 0, 0] : [2, 3, 0];
      const radius = source === HOST ? 10 : 8;
      for (let step = 1; step <= 12; step++) {
        view.orbit(0, -0.5);
        const eye = frame().cameraPosition ?? [];
        const angle = (step * Math.PI) / 2;
        close(eye, [
          center[0] ?? 0,
          (center[1] ?? 0) + radius * Math.sin(angle),
          -(source === HOST ? -1 : 1) * radius * Math.cos(angle),
        ]);
        expect(frame().viewProjection.every(Number.isFinite)).toBe(true);
      }
      close(frame().viewProjection, initial.viewProjection, 6);
      view.resetCamera();
      view.orbit(0, -0.499999);
      const before = frame().viewProjection.slice();
      view.orbit(0, -0.000002);
      const after = frame().viewProjection;
      expect(after).not.toEqual(before);
      expect(Math.max(...after.map((value, i) => Math.abs(value - (before[i] ?? 0))))).toBeLessThan(
        0.001,
      );
      view.dispose();
    },
  );

  it('[CAM-R035] keeps unit rotation and radius stable after thousands of mixed inputs', () => {
    let state = createDefaultCamera();
    for (let i = 0; i < 5000; i++)
      state = orbitCamera(state, ((i % 7) - 3) * 0.001, ((i % 5) - 2) * 0.002);
    expect(state.rotation).toBeDefined();
    expect(Math.hypot(...(state.rotation ?? []))).toBeCloseTo(1, 12);
    expect(Math.hypot(...eyePosition(state))).toBeCloseTo(10, 10);
    expect(cameraFrame(state, 1).viewProjection.every(Number.isFinite)).toBe(true);
  });

  it('[CAM-R036] snapshots rotation independently and reset restores exact default state and frame', () => {
    const { view, frame } = model(SCENE);
    const initial = frame();
    view.orbit(0.3, 0.2);
    view.orbit(-0.1, 0.4);
    const snapshot = view.getCamera();
    const value = snapshot.rotation;
    expect(value).toBeDefined();
    if (value === undefined) throw new Error('missing canonical quaternion');
    const expected = [...value];
    (value as unknown as number[])[0] = Number.NaN;
    expect(view.getCamera().rotation).toEqual(expected);
    view.zoom(0.2);
    expect(view.getCamera().rotation).toEqual(expected);
    view.resetCamera();
    expect(view.getCamera()).toEqual(createDefaultCamera());
    expect(Object.hasOwn(view.getCamera(), 'rotation')).toBe(false);
    expect(frame()).toEqual(initial);
    view.dispose();
  });

  it('[CAM-R036] prefers canonical orientation over counters and preserves legacy math inputs', () => {
    const host = { ...createDefaultCamera(), yaw: 0.7, pitch: 0.4 };
    const legacy = sceneCameraFrame(POSE, host, 1);
    const canonical = sceneCameraFrame(POSE, { ...host, rotation: [0, 0, 0, 1] }, 1);
    expect(canonical).toEqual(sceneCameraFrame(POSE, createDefaultCamera(), 1));
    expect(legacy).not.toEqual(canonical);
    const initialized = orbitCamera(host, 0, 0);
    close(sceneCameraFrame(POSE, initialized, 1).viewProjection, legacy.viewProjection, 6);
    const state = orbitCamera(initialized, 0.3, -0.1);
    const roundtrip: CameraView = JSON.parse(JSON.stringify(state));
    expect(cameraFrame(roundtrip, 1)).toEqual(cameraFrame(state, 1));
  });

  it('[CAM-R037] ignores nonfinite pairs and reduces huge finite deltas before trigonometry', () => {
    const { view, frame } = model(SCENE);
    view.orbit(0.3, 0.2);
    const before = view.getCamera();
    view.orbit(0.5, Number.NaN);
    view.orbit(Number.POSITIVE_INFINITY, 0.2);
    expect(view.getCamera()).toEqual(before);
    view.orbit(Number.MAX_VALUE, -Number.MAX_VALUE);
    expect(frame().viewProjection.every(Number.isFinite)).toBe(true);
    expect(Math.hypot(...(view.getCamera().rotation ?? []))).toBeCloseTo(1, 12);
    const a = orbitCamera(createDefaultCamera(), 123456.25, -123456.125);
    const b = orbitCamera(createDefaultCamera(), 0.25, -0.125);
    expect(cameraFrame(a, 1)).toEqual(cameraFrame(b, 1));
    view.dispose();
  });

  it('[CAM-R036] rejects malformed canonical quaternions with a coded camera error', () => {
    for (const rotation of [
      [0, 0, 0, 0],
      [Number.MIN_VALUE, Number.MIN_VALUE, 0, 0],
      [0, 0, 0, 1e-12],
      [0, 0, 0, Number.NaN],
      [0, 0, 0],
      [0, 0, 0, 1, 1],
    ]) {
      const state = { ...createDefaultCamera(), rotation } as unknown as CameraView;
      expect(() => sceneCameraFrame(POSE, state, 1)).toThrow(
        expect.objectContaining({ code: 'CAM-E002' }),
      );
    }
  });

  it('[CAM-R036] normalizes extreme finite quaternion values without changing orbit radius', () => {
    for (const value of [1e-10, 1e308]) {
      const state: CameraView = { ...createDefaultCamera(), rotation: [value, value, 0, 0] };
      const frame = sceneCameraFrame(POSE, state, 1);
      close(frame.cameraPosition, [2, 3, 8]);
      expect(frame.viewProjection.every(Number.isFinite)).toBe(true);
    }
  });

  it('[CAM-R036] rejects invalid supplied rotation even when orbit deltas are ignored', () => {
    for (const rotation of [
      null,
      1,
      [0, 0, 0, 0],
      [Number.MIN_VALUE, Number.MIN_VALUE, 0, 0],
      [0, 0, 0, 1e-12],
      [0, 0, 1],
      [0, 0, Number.NaN, 1],
      Object.assign(new Array<number>(4), { 0: 0, 2: 0, 3: 1 }),
    ]) {
      const state = { ...createDefaultCamera(), rotation } as unknown as CameraView;
      expect(() => orbitCamera(state, Number.NaN, 0)).toThrow(
        expect.objectContaining({ code: 'CAM-E002' }),
      );
    }
  });
});
