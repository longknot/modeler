import { describe, expect, it } from 'vitest';

import { createCameraHarness } from './helpers.js';

describe('camera reset', () => {
  it('[CAM-R005] restores every documented default', () => {
    const { view } = createCameraHarness();
    view.orbit(0.8, -0.4);
    view.zoom(1.5);
    view.resize(100, 50, 2);
    expect(view.getCamera().yaw).not.toBe(0);

    view.resetCamera();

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

  it('[CAM-R005] requests an immediate re-render', () => {
    const { backend, view } = createCameraHarness();
    view.orbit(0.2, 0);
    backend.state.renders.length = 0;
    view.resetCamera();
    expect(backend.state.renders).toHaveLength(1);
    view.dispose();
  });
});
