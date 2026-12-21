import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import type { Scheduler } from '../../../src/index.js';
import { expectModelerError, fakeBackend } from './helpers.js';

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

const ANIMATED_SOURCE = `
  startshape S
  duration 1
  fps 10
  maxiter 10
  rule S : PATH dynamic { VERTEX }
  rule PATH { 2/2*{x 1} FRAME{} }
`;

function lastX(backend: ReturnType<typeof fakeBackend>): number | undefined {
  const buffers = backend.state.uploads.at(-1);
  return buffers?.positions[0];
}

describe('public api playback', () => {
  it('[API-R019] seeks, re-evaluates, renders, and reports progress', () => {
    const backend = fakeBackend();
    const scheduler = new FakeScheduler();
    const view = createModeler({ backend, scheduler });
    expect(view.compile(ANIMATED_SOURCE).ok).toBe(true);

    const progress: Array<[number, number]> = [];
    const unsubscribe = view.onProgress((current, total) => progress.push([current, total]));

    view.seek(0.1);
    expect(lastX(backend)).toBeCloseTo(1);
    expect(progress.at(-1)).toEqual([0.1, 1]);

    view.seek(0.05);
    expect(lastX(backend)).toBeCloseTo(0.75);

    unsubscribe();
    view.seek(0.1);
    expect(progress.at(-1)).toEqual([0.05, 1]);

    view.dispose();
  });

  it('[API-R019] plays, pauses, and requires a positive duration', () => {
    const backend = fakeBackend();
    const scheduler = new FakeScheduler();
    const view = createModeler({ backend, scheduler });
    expect(view.compile(ANIMATED_SOURCE).ok).toBe(true);

    const before = backend.state.renders.length;
    view.play();
    scheduler.advance(50);
    expect(backend.state.renders.length).toBeGreaterThan(before);
    expect(lastX(backend)).toBeCloseTo(0.75);

    view.pause();
    const renders = backend.state.renders.length;
    scheduler.advance(500);
    expect(backend.state.renders.length).toBe(renders);

    view.dispose();

    const noDuration = createModeler({ backend: fakeBackend() });
    expect(noDuration.compile('startshape S\nrule S { VERTEX }').ok).toBe(true);
    expectModelerError(() => noDuration.play(), 'API-E004');
    noDuration.dispose();
  });
});

it('[API-R042] tracks accepted sample time through redraw and rollback', () => {
  for (const source of [
    ANIMATED_SOURCE,
    ANIMATED_SOURCE.replace(' dynamic { VERTEX }', ' { BALL {} }'),
  ]) {
    const backend = fakeBackend();
    const scheduler = new FakeScheduler();
    const view = createModeler({ backend, scheduler });
    const time = () => backend.state.renders.at(-1)?.time;
    expect(view.compile(source).ok).toBe(true);
    expect(time()).toBe(0);
    view.play();
    scheduler.advance(50);
    view.pause();
    expect(time()).toBeCloseTo(0.05);
    view.seek(0.375);
    view.resize(320, 180);
    expect(time()).toBe(0.375);
    backend.setRenderError(Error('failed'));
    expect(() => view.seek(0.625)).toThrow();
    backend.setRenderError(undefined);
    view.resize(640, 480);
    expect(time()).toBe(0.375);
    view.seek(2);
    expect(time()).toBe(1);
    view.dispose();
  }
});

it('[API-R042] supports shader-only seeks without a duration and resets on compilation', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  const source = 'startshape S\nrule S { BALL {} }';
  expect(view.compile(source).ok).toBe(true);
  view.seek(5);
  expect(backend.state.renders.at(-1)?.time).toBe(5);
  view.seek(-1);
  expect(backend.state.renders.at(-1)?.time).toBe(0);
  view.seek(1);
  expect(view.compile(source).ok).toBe(true);
  expect(backend.state.renders.at(-1)?.time).toBe(0);
  view.dispose();
});
