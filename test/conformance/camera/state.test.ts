import { describe, expect, it } from 'vitest';

import { MAX_DISTANCE, MIN_DISTANCE } from '../../../src/camera/index.js';
import { CameraError, attachOrbitControls, createModeler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';
import { createCameraHarness } from './helpers.js';

describe('camera state', () => {
  it('[CAM-R002] exposes the documented defaults', () => {
    const { view } = createCameraHarness();
    expect(view.getCamera()).toEqual({
      yaw: 0,
      pitch: 0,
      distance: 10,
      target: [0, 0, 0],
      fov: (40 * Math.PI) / 180,
      near: 0.01,
      far: 20000,
    });
    view.dispose();
  });

  it('[CAM-R002] returns fresh copies, permits full turns and clamps distance only', () => {
    const { view } = createCameraHarness();
    const first = view.getCamera();
    (first.target as unknown as number[])[0] = 99;
    expect(view.getCamera().target).toEqual([0, 0, 0]);

    for (let index = 0; index < 10; index += 1) view.orbit(0, 1);
    expect(view.getCamera().pitch).toBeCloseTo(0, 12);
    expect(Math.hypot(...(view.getCamera().rotation ?? []))).toBeCloseTo(1, 12);
    for (let index = 0; index < 10; index += 1) view.orbit(0, -1);
    expect(view.getCamera().pitch).toBeCloseTo(0, 12);
    expect(Math.hypot(...(view.getCamera().rotation ?? []))).toBeCloseTo(1, 12);

    for (let index = 0; index < 100; index += 1) view.zoom(10);
    expect(view.getCamera().distance).toBe(MAX_DISTANCE);
    for (let index = 0; index < 1000; index += 1) view.zoom(-10);
    expect(view.getCamera().distance).toBe(MIN_DISTANCE);

    const before = view.getCamera();
    view.orbit(Number.NaN, 0);
    view.orbit(0, Number.POSITIVE_INFINITY);
    view.zoom(Number.NaN);
    expect(view.getCamera()).toEqual(before);
    view.dispose();
  });

  it('[CAM-R002] normalizes yaw into [-pi, pi)', () => {
    const { view } = createCameraHarness();
    for (let index = 0; index < 7; index += 1) view.orbit(0.5, 0);
    const { yaw } = view.getCamera();
    expect(yaw).toBeGreaterThanOrEqual(-Math.PI);
    expect(yaw).toBeLessThan(Math.PI);
    view.dispose();
  });

  it('[API-R018] exposes camera members and controls from the package root', () => {
    const view = createModeler({ backend: fakeBackend() });
    for (const method of ['getCamera', 'orbit', 'zoom', 'resetCamera', 'resize'] as const) {
      expect(typeof view[method]).toBe('function');
    }
    expect(typeof attachOrbitControls).toBe('function');
    expect(CameraError).toBeTypeOf('function');
    view.dispose();
  });
});
