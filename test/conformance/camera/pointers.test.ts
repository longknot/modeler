import { describe, expect, it } from 'vitest';

import { attachOrbitControls } from '../../../src/index.js';
import { createCameraHarness, fakeCanvas, pointerEvent } from './helpers.js';

describe('camera pointer selection', () => {
  it('[CAM-R010] uses one primary pointer and ignores additional pointers', () => {
    const { view } = createCameraHarness();
    const canvas = fakeCanvas(800, 600);
    const detach = attachOrbitControls(view, canvas as unknown as HTMLCanvasElement);

    canvas.dispatch('pointerdown', pointerEvent({ pointerId: 1, clientX: 0, clientY: 0 }));
    canvas.dispatch('pointerdown', pointerEvent({ pointerId: 2, clientX: 400, clientY: 300 }));
    canvas.dispatch('pointermove', pointerEvent({ pointerId: 2, clientX: 800, clientY: 600 }));
    expect(view.getCamera().yaw).toBe(0);
    expect(canvas.captured).toEqual([1]);

    canvas.dispatch('pointermove', pointerEvent({ pointerId: 1, clientX: 200, clientY: 0 }));
    expect(view.getCamera().yaw).toBeCloseTo(-Math.PI / 4, 12);
    detach();
    view.dispose();
  });

  it('[CAM-R010] ignores non-primary mouse buttons', () => {
    const { view } = createCameraHarness();
    const canvas = fakeCanvas();
    const detach = attachOrbitControls(view, canvas as unknown as HTMLCanvasElement);

    canvas.dispatch(
      'pointerdown',
      pointerEvent({ pointerId: 3, clientX: 0, clientY: 0, button: 2 }),
    );
    canvas.dispatch('pointermove', pointerEvent({ pointerId: 3, clientX: 400, clientY: 0 }));
    expect(view.getCamera().yaw).toBe(0);
    expect(canvas.captured).toEqual([]);
    detach();
    view.dispose();
  });
});
