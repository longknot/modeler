import { describe, expect, it } from 'vitest';

import { MAX_DISTANCE, MIN_DISTANCE } from '../../../src/camera/index.js';
import { createCameraHarness } from './helpers.js';

describe('camera zoom', () => {
  it('[CAM-R004] changes distance multiplicatively', () => {
    const { view } = createCameraHarness();
    view.zoom(Math.log(2));
    expect(view.getCamera().distance).toBeCloseTo(20, 12);
    view.zoom(-Math.log(4));
    expect(view.getCamera().distance).toBeCloseTo(5, 12);
    view.dispose();
  });

  it('[CAM-R004] clamps distance to the documented range', () => {
    const { view } = createCameraHarness();
    view.zoom(1000);
    expect(view.getCamera().distance).toBe(MAX_DISTANCE);
    view.zoom(-1000);
    expect(view.getCamera().distance).toBe(MIN_DISTANCE);
    view.dispose();
  });

  it('[CAM-R004] ignores non-finite zoom deltas', () => {
    const { view } = createCameraHarness();
    const before = view.getCamera();
    view.zoom(Number.NaN);
    view.zoom(Number.POSITIVE_INFINITY);
    expect(view.getCamera()).toEqual(before);
    view.dispose();
  });
});
