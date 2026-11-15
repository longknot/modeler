import { describe, expect, it } from 'vitest';

import { cameraFrame } from '../../../src/camera/index.js';
import { createCameraHarness } from './helpers.js';

describe('camera aspect', () => {
  it('[CAM-R007] resize updates only the projection aspect', () => {
    const { backend, view } = createCameraHarness();
    const before = view.getCamera();
    backend.state.renders.length = 0;

    view.resize(200, 100, 2);

    expect(view.getCamera()).toEqual(before);
    expect(backend.state.calls).toContain('resize');
    expect(backend.state.renders).toHaveLength(1);
    const expected = cameraFrame(before, 2);
    expect(Array.from(backend.state.renders[0]?.viewProjection ?? [])).toEqual(
      Array.from(expected.viewProjection),
    );
    view.dispose();
  });

  it('[CAM-R007] dpr scales both dimensions and leaves the aspect unchanged', () => {
    const { backend, view } = createCameraHarness();
    backend.state.renders.length = 0;
    view.resize(200, 100, 1);
    view.resize(200, 100, 3);
    const first = cameraFrame(view.getCamera(), 2);
    const second = cameraFrame(view.getCamera(), 2);
    expect(Array.from(backend.state.renders[0]?.viewProjection ?? [])).toEqual(
      Array.from(first.viewProjection),
    );
    expect(Array.from(backend.state.renders[1]?.viewProjection ?? [])).toEqual(
      Array.from(second.viewProjection),
    );
    view.dispose();
  });

  it('[CAM-R007] ignores invalid resize dimensions', () => {
    const { backend, view } = createCameraHarness();
    const before = view.getCamera();
    backend.state.calls.length = 0;
    backend.state.renders.length = 0;

    view.resize(0, 100, 1);
    view.resize(100, Number.NaN, 1);
    view.resize(100, 100, 0);

    expect(view.getCamera()).toEqual(before);
    expect(backend.state.calls).not.toContain('resize');
    expect(backend.state.renders).toHaveLength(0);
    view.dispose();
  });
});
