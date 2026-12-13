import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import type { Scheduler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';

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
  startshape S
  duration 1
  fps 10
  maxiter 10
  rule S : PATH dynamic { VERTEX }
  rule PATH { 2/2*{x 1} FRAME{} }
`;

function buffers(backend: ReturnType<typeof fakeBackend>) {
  const value = backend.state.uploads.at(-1);
  if (value === undefined) throw new Error('expected uploaded geometry');
  return {
    positions: [...value.positions],
    normals: [...value.normals],
    colors: [...value.colors],
    weights: [...value.weights],
    bones: [...value.bones],
  };
}

describe('animation seek determinism', () => {
  it('[ANIM-R002] seek and playback produce identical evaluated geometry', () => {
    const soughtBackend = fakeBackend();
    const sought = createModeler({ backend: soughtBackend });
    expect(sought.compile(SOURCE).ok).toBe(true);
    sought.seek(0.05);
    const soughtBuffers = buffers(soughtBackend);
    sought.dispose();

    const scheduler = new FakeScheduler();
    const playedBackend = fakeBackend();
    const played = createModeler({ backend: playedBackend, scheduler });
    expect(played.compile(SOURCE).ok).toBe(true);
    played.play();
    scheduler.advance(50);
    const playedBuffers = buffers(playedBackend);
    played.dispose();

    expect(playedBuffers).toEqual(soughtBuffers);
  });
});
