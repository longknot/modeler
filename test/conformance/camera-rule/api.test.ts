import { describe, expect, it } from 'vitest';

import { cameraPoseFrame, createDefaultCamera } from '../../../src/camera/index.js';
import { createModeler } from '../../../src/index.js';
import type { Scheduler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';
import { evaluateSource } from './helpers.js';

class FakeScheduler implements Scheduler {
  nowValue = 0;
  private nextHandle = 1;
  private readonly callbacks = new Map<number, (timestamp: number) => void>();

  now(): number {
    return this.nowValue;
  }

  request(callback: (timestamp: number) => void): number {
    const handle = this.nextHandle++;
    this.callbacks.set(handle, callback);
    return handle;
  }

  cancel(handle: number): void {
    this.callbacks.delete(handle);
  }

  advance(ms: number): void {
    this.nowValue += ms;
    const pending = [...this.callbacks.values()];
    this.callbacks.clear();
    for (const callback of pending) callback(this.nowValue);
  }
}

const SOURCE = `
  camerarule CAM
  startshape S
  duration 1
  fps 10
  maxiter 20
  rule S { LINETO { x 1 } }
  rule CAM { FRAME { z -10 } FRAME { x 1 } }
`;

describe('public api scene camera', () => {
  it('[API-R021] uses a resolved cameratarget pose for rendering', () => {
    const targetSource = `
      camerarule CAM
      cameratarget TARGET
      startshape S
      rule S { LINETO { x 1 } }
      rule CAM { FRAME { z -10 } }
      rule TARGET { FRAME { x 5 } }
    `;
    const evaluated = evaluateSource(targetSource);
    expect(evaluated.ok).toBe(true);
    if (!evaluated.ok || evaluated.stream.camera === undefined) return;
    const host = createDefaultCamera();
    const expected = cameraPoseFrame(evaluated.stream.camera, host.fov, 1, host.near, host.far);
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(targetSource).ok).toBe(true);
    expect(Array.from(backend.state.renders[0]?.viewProjection ?? [])).toEqual(
      Array.from(expected.viewProjection),
    );
    view.dispose();
  });

  it('[API-R021] refreshes the scene camera on compile, seek, playback, and PNG', async () => {
    const backend = fakeBackend();
    const scheduler = new FakeScheduler();
    const view = createModeler({ backend, scheduler });
    expect(view.compile(SOURCE).ok).toBe(true);
    expect(backend.state.renders[0]?.cameraPosition).toEqual([0, 0, -10]);

    view.seek(0.05);
    expect(backend.state.renders.at(-1)?.cameraPosition).toEqual([0.5, 0, -10]);

    view.play();
    scheduler.advance(50);
    expect(backend.state.renders.at(-1)?.cameraPosition).toEqual([1, 0, -10]);
    view.pause();

    backend.state.renders.length = 0;
    await view.exportPNG(2, 2);
    expect(backend.state.renders[0]?.cameraPosition).toEqual([1, 0, -10]);
    view.dispose();
  });
});
