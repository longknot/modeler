import { describe, expect, it } from 'vitest';

import { createCameraHarness } from './helpers.js';

describe('camera is view-only', () => {
  it('[CAM-R001] does not change compiled geometry or STL output', () => {
    const { view } = createCameraHarness();
    const before = Array.from(view.exportSTL());
    const params = view.getParams();

    view.orbit(0.4, -0.2);
    view.zoom(0.7);
    view.resize(320, 240, 2);
    view.resetCamera();

    expect(Array.from(view.exportSTL())).toEqual(before);
    expect(view.getParams()).toEqual(params);
    expect(view.getParamValues()).toEqual({});
    view.dispose();
  });

  it('[CAM-R001] does not change later compile results', () => {
    const { view } = createCameraHarness();
    const baseline = Array.from(view.exportSTL());
    view.orbit(1, 1);
    const result = view.compile('startshape SCENE\nrule SCENE { LINETO { x 1 } }');
    expect(result.ok).toBe(true);
    expect(view.getCamera().yaw).not.toBe(0);
    expect(Array.from(view.exportSTL())).toEqual(baseline);
    view.dispose();
  });
});
