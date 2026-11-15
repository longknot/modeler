import { describe, expect, it } from 'vitest';

import { attachOrbitControls } from '../../../src/index.js';
import { expectModelerError } from '../api/helpers.js';
import { createCameraHarness, fakeCanvas, pointerEvent } from './helpers.js';

describe('camera lifecycle', () => {
  it('[CAM-R009] camera methods throw API-E001 after dispose', () => {
    const { view } = createCameraHarness();
    view.dispose();

    expectModelerError(() => view.getCamera(), 'API-E001');
    expectModelerError(() => view.orbit(0.1, 0), 'API-E001');
    expectModelerError(() => view.zoom(0.1), 'API-E001');
    expectModelerError(() => view.resetCamera(), 'API-E001');
    expectModelerError(() => view.resize(100, 100, 1), 'API-E001');
  });

  it('[CAM-R009] attached input after dispose does not throw or corrupt state', () => {
    const { view } = createCameraHarness();
    const canvas = fakeCanvas();
    const detach = attachOrbitControls(view, canvas as unknown as HTMLCanvasElement);
    view.dispose();

    expect(() => {
      canvas.dispatch('pointerdown', pointerEvent({ pointerId: 1, clientX: 0, clientY: 0 }));
      canvas.dispatch('pointermove', pointerEvent({ pointerId: 1, clientX: 100, clientY: 0 }));
      canvas.dispatch('wheel', { deltaY: 100, preventDefault: () => undefined });
    }).not.toThrow();
    expect(() => detach()).not.toThrow();
  });
});
