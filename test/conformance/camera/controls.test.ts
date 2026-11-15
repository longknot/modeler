import { describe, expect, it, vi } from 'vitest';

import { CameraError, attachOrbitControls } from '../../../src/index.js';
import { createCameraHarness, fakeCanvas, pointerEvent } from './helpers.js';

describe('orbit controls helper', () => {
  it('[CAM-R008] orbits with a captured primary pointer and detaches idempotently', () => {
    const { view } = createCameraHarness();
    const canvas = fakeCanvas(800, 600);
    canvas.style.touchAction = 'pan-y';
    const detach = attachOrbitControls(view, canvas as unknown as HTMLCanvasElement);

    expect(canvas.style.touchAction).toBe('none');
    expect(canvas.listenerCount('pointerdown')).toBe(1);
    expect(canvas.listenerCount('wheel')).toBe(1);

    canvas.dispatch('pointerdown', pointerEvent({ pointerId: 7, clientX: 100, clientY: 100 }));
    expect(canvas.captured).toEqual([7]);
    canvas.dispatch('pointermove', pointerEvent({ pointerId: 7, clientX: 300, clientY: 100 }));
    expect(view.getCamera().yaw).toBeCloseTo(-Math.PI / 4, 12);
    canvas.dispatch('pointerup', pointerEvent({ pointerId: 7, clientX: 300, clientY: 100 }));
    expect(canvas.released).toEqual([7]);

    detach();
    detach();
    expect(canvas.listenerCount('pointerdown')).toBe(0);
    expect(canvas.listenerCount('wheel')).toBe(0);
    expect(canvas.style.touchAction).toBe('pan-y');

    const afterDetach = view.getCamera().yaw;
    canvas.dispatch('pointerdown', pointerEvent({ pointerId: 9, clientX: 0, clientY: 0 }));
    canvas.dispatch('pointermove', pointerEvent({ pointerId: 9, clientX: 400, clientY: 0 }));
    expect(view.getCamera().yaw).toBe(afterDetach);
    view.dispose();
  });

  it('[CAM-R004] wheel zooms within limits and prevents page scrolling', () => {
    const { view } = createCameraHarness();
    const canvas = fakeCanvas();
    const detach = attachOrbitControls(view, canvas as unknown as HTMLCanvasElement, {
      zoomSensitivity: 0.001,
      minDistance: 5,
      maxDistance: 15,
    });
    expect(canvas.listeners.get('wheel')?.[0]?.options).toEqual({ passive: false });

    const preventDefault = vi.fn();
    canvas.dispatch('wheel', { deltaY: 1000, preventDefault });

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(view.getCamera().distance).toBeCloseTo(15, 12);

    canvas.dispatch('wheel', { deltaY: -10000, preventDefault });
    expect(view.getCamera().distance).toBeCloseTo(5, 12);
    detach();
    view.dispose();
  });

  it('[CAM-R008] normalizes sensitivities and inverted limits', () => {
    const { view } = createCameraHarness();
    const canvas = fakeCanvas(800, 600);
    const detach = attachOrbitControls(view, canvas as unknown as HTMLCanvasElement, {
      orbitSensitivity: Math.PI / 2,
      zoomSensitivity: Number.NaN,
      minDistance: 15,
      maxDistance: 5,
    });

    canvas.dispatch('pointerdown', pointerEvent({ pointerId: 1, clientX: 0, clientY: 0 }));
    canvas.dispatch('pointermove', pointerEvent({ pointerId: 1, clientX: 400, clientY: 0 }));
    expect(view.getCamera().yaw).toBeCloseTo(-Math.PI / 4, 12);

    canvas.dispatch('wheel', { deltaY: 1000, preventDefault: () => undefined });
    expect(view.getCamera().distance).toBeCloseTo(15, 12);
    detach();
    view.dispose();
  });

  it('[CAM-R008] rejects non-canvas input with CAM-E001', () => {
    const { view } = createCameraHarness();
    expect(() => attachOrbitControls(view, {} as HTMLCanvasElement)).toThrowError(CameraError);
    try {
      attachOrbitControls(view, {} as HTMLCanvasElement);
    } catch (error) {
      expect((error as CameraError).code).toBe('CAM-E001');
    }
    view.dispose();
  });

  it('[API-R018] exposes the helper from the package root', () => {
    expect(attachOrbitControls).toBeTypeOf('function');
    expect(new CameraError('CAM-E001', 'x')).toBeInstanceOf(Error);
  });
});
