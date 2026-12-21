import { describe, expect, it } from 'vitest';

import { createTimeline } from '../../../src/animation/index.js';
import type { Scheduler } from '../../../src/animation/index.js';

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

  advance(ms: number, frameLag = 0): void {
    this.nowValue += ms;
    const pending = [...this.callbacks.values()];
    this.callbacks.clear();
    for (const callback of pending) callback(this.nowValue - frameLag);
  }
}

describe('timeline', () => {
  it('[ANIM-R001] derives scene time only from the injected scheduler', () => {
    const scheduler = new FakeScheduler();
    const ticks: number[] = [];
    const timeline = createTimeline({
      scheduler,
      duration: 10,
      onTick: (t) => ticks.push(t),
    });

    timeline.play();
    scheduler.advance(2500);
    expect(ticks).toEqual([2.5]);
    expect(timeline.time).toBe(2.5);
  });

  it('[ANIM-R002] seeks to the same time as playback', () => {
    const played = new FakeScheduler();
    const playedTimes: number[] = [];
    const playedTimeline = createTimeline({
      scheduler: played,
      duration: 5,
      onTick: (t) => playedTimes.push(t),
    });
    playedTimeline.play();
    played.advance(5000);

    const soughtTimes: number[] = [];
    const seekTimeline = createTimeline({
      scheduler: new FakeScheduler(),
      duration: 5,
      onTick: (t) => soughtTimes.push(t),
    });
    seekTimeline.seek(5);

    expect(soughtTimes).toEqual(playedTimes);
  });

  it('[ANIM-R003] uses only the injected scheduler for clock access', () => {
    const scheduler = new FakeScheduler();
    const timeline = createTimeline({ scheduler, duration: 5 });
    timeline.play();
    scheduler.advance(1000);
    timeline.pause();
    expect(scheduler.nowValue).toBe(1000);
  });

  it('[ANIM-R004] reports progress and isolates callback failures', () => {
    const scheduler = new FakeScheduler();
    const progress: Array<[number, number]> = [];
    const timeline = createTimeline({
      scheduler,
      duration: 4,
      onProgress: (current, total) => progress.push([current, total]),
    });
    timeline.seek(2);
    timeline.seek(2);
    expect(progress).toEqual([[2, 4]]);

    const failing = createTimeline({
      scheduler: new FakeScheduler(),
      duration: 4,
      onProgress: () => {
        throw new Error('callback failed');
      },
    });
    expect(() => failing.seek(1)).not.toThrow();
  });

  it('[ANIM-R005] holds the restored time for stale frames after resume and seek', () => {
    const scheduler = new FakeScheduler();
    const ticks: number[] = [];
    const progress: number[] = [];
    const timeline = createTimeline({
      scheduler,
      duration: 10,
      onTick: (t) => ticks.push(t),
      onProgress: (t) => progress.push(t),
    });
    timeline.play();
    scheduler.advance(2000);
    timeline.pause();
    scheduler.advance(500);
    timeline.play();
    scheduler.advance(10, 110);
    expect(timeline.time).toBe(2);
    expect(ticks).toEqual([2]);
    expect(progress).toEqual([2]);
    scheduler.advance(40);
    expect(timeline.time).toBe(2.05);
    timeline.seek(1);
    scheduler.advance(10, 15);
    scheduler.advance(40);
    expect(ticks).toEqual([2, 2.05, 1, 1.05]);
    expect(progress).toEqual(ticks);
  });

  it('[ANIM-R005] pause and resume derive time from timestamps', () => {
    const scheduler = new FakeScheduler();
    const ticks: number[] = [];
    const timeline = createTimeline({
      scheduler,
      duration: 10,
      onTick: (t) => ticks.push(t),
    });

    timeline.play();
    scheduler.advance(1000);
    timeline.pause();
    scheduler.advance(5000);
    timeline.play();
    scheduler.advance(1000);
    expect(ticks).toEqual([1, 2]);

    timeline.pause();
    timeline.seek(10);
    timeline.play();
    scheduler.advance(1000);
    expect(ticks.at(-2)).toBe(0);
    expect(ticks.at(-1)).toBe(1);
  });
});
