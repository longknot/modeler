import { describe, expect, it } from 'vitest';

import { createCameraHarness } from './helpers.js';

describe('camera orbit', () => {
  it('[CAM-R003] dragging right decreases yaw', () => {
    const { view } = createCameraHarness();
    view.orbit(0.25, 0);
    expect(view.getCamera().yaw).toBeCloseTo(-Math.PI / 4, 12);
    view.dispose();
  });

  it('[CAM-R003] vertical input continues beyond the old pole limit', () => {
    const { view, backend } = createCameraHarness();
    view.orbit(0, -0.25);
    expect(view.getCamera().pitch).toBeCloseTo(Math.PI / 4, 12);
    view.orbit(0, -0.5);
    expect(view.getCamera().pitch).toBeCloseTo((3 * Math.PI) / 4, 12);
    expect(Number.isFinite(view.getCamera().pitch)).toBe(true);
    expect(backend.state.renders.at(-1)?.cameraPosition?.[2]).toBeLessThan(0);
    expect(backend.state.renders.at(-1)?.viewProjection.every(Number.isFinite)).toBe(true);
    view.dispose();
  });

  it('[CAM-R003] requests one re-render per camera change', () => {
    const { backend, view } = createCameraHarness();
    expect(backend.state.renders).toHaveLength(1);
    view.orbit(0.1, 0);
    expect(backend.state.renders).toHaveLength(2);
    view.orbit(0, 0.1);
    expect(backend.state.renders).toHaveLength(3);
    view.dispose();
  });

  it('[CAM-R003] ignores non-finite pointer deltas', () => {
    const { view } = createCameraHarness();
    const before = view.getCamera();
    view.orbit(Number.NaN, 0.5);
    view.orbit(0.5, Number.NEGATIVE_INFINITY);
    expect(view.getCamera()).toEqual(before);
    view.dispose();
  });
});
