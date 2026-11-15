import { describe, expect, it } from 'vitest';

import { cameraFrame } from '../../../src/camera/index.js';
import { createCameraHarness } from './helpers.js';

describe('camera rendering and export', () => {
  it('[CAM-R006] renders the camera viewProjection and cameraPosition', () => {
    const { backend, view } = createCameraHarness();
    view.orbit(0.5, 0.25);
    view.zoom(0.3);
    const frame = backend.state.renders.at(-1);
    const expected = cameraFrame(view.getCamera(), 1);
    expect(Array.from(frame?.viewProjection ?? [])).toEqual(Array.from(expected.viewProjection));
    expect(frame?.cameraPosition).toEqual(expected.cameraPosition);
    view.dispose();
  });

  it('[CAM-R006] exportPNG uses the requested aspect and restores the view frame', async () => {
    const { backend, view } = createCameraHarness();
    view.orbit(0.4, -0.2);
    view.resize(300, 100, 1);
    backend.state.renders.length = 0;

    await view.exportPNG(4, 2);

    expect(backend.state.renders).toHaveLength(2);
    const exported = backend.state.renders[0];
    const expectedExport = cameraFrame(view.getCamera(), 2);
    expect(Array.from(exported?.viewProjection ?? [])).toEqual(
      Array.from(expectedExport.viewProjection),
    );
    expect(exported?.cameraPosition).toEqual(expectedExport.cameraPosition);

    const restored = backend.state.renders[1];
    const expectedView = cameraFrame(view.getCamera(), 3);
    expect(Array.from(restored?.viewProjection ?? [])).toEqual(
      Array.from(expectedView.viewProjection),
    );
    view.dispose();
  });

  it('[CAM-R006] exportSTL ignores the camera', () => {
    const { view } = createCameraHarness();
    const before = Array.from(view.exportSTL());
    view.orbit(1.2, -0.7);
    view.zoom(-0.9);
    expect(Array.from(view.exportSTL())).toEqual(before);
    view.dispose();
  });
});
