import { describe, expect, it } from 'vitest';

import {
  DEFAULT_DISTANCE,
  DEFAULT_PITCH,
  DEFAULT_YAW,
  createDefaultCamera,
} from '../../../src/camera/index.js';
import { createModeler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';

const SOURCE = `
  camerarule CAM
  startshape S
  rule S { LINETO { x 1 } }
  rule CAM { FRAME { z -10 } }
`;

describe('host camera remains unchanged', () => {
  it('[CAM-R016] keeps host orbit state and getCamera semantics', () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(SOURCE).ok).toBe(true);
    expect(view.getCamera()).toEqual(createDefaultCamera());

    view.orbit(0.25, 0);
    expect(view.getCamera().yaw).not.toBe(DEFAULT_YAW);
    expect(view.getCamera().pitch).toBe(DEFAULT_PITCH);
    const orbitEye = backend.state.renders.at(-1)?.cameraPosition;
    expect(orbitEye?.[0]).toBeCloseTo(10 * Math.SQRT1_2);
    expect(orbitEye?.[1]).toBeCloseTo(0);
    expect(orbitEye?.[2]).toBeCloseTo(-10 * Math.SQRT1_2);

    view.zoom(0.5);
    expect(view.getCamera().distance).not.toBe(DEFAULT_DISTANCE);

    view.resetCamera();
    expect(view.getCamera()).toEqual(createDefaultCamera());
    expect(backend.state.renders.at(-1)?.cameraPosition).toEqual([0, 0, -10]);
    view.dispose();
  });
});
