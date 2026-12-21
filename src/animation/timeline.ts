import type { Scheduler, Timeline, TimelineDeps } from './types.js';
import { TimelineError } from './types.js';

export function createTimeline(deps: TimelineDeps): Timeline {
  if (typeof deps !== 'object' || deps === null) {
    throw new TimelineError('ANIM-E001', 'Timeline dependencies must be an object');
  }
  if (!Number.isFinite(deps.duration) || deps.duration <= 0) {
    throw new TimelineError('ANIM-E001', 'Timeline duration must be a positive finite number');
  }
  validateScheduler(deps.scheduler);

  let time = 0;
  let playing = false;
  let base = 0;
  let handle: number | null = null;

  const clamp = (value: number): number => Math.min(deps.duration, Math.max(0, value));

  const emit = (value: number): void => {
    try {
      deps.onProgress?.(value, deps.duration);
    } catch {
      return;
    }
  };

  const update = (value: number): void => {
    if (value === time) return;
    try {
      deps.onTick?.(value);
    } catch (error) {
      playing = false;
      if (handle !== null) deps.scheduler.cancel(handle);
      handle = null;
      throw error;
    }
    time = value;
    emit(value);
  };

  const schedule = (): void => {
    if (!playing) return;
    handle = deps.scheduler.request((timestamp) => {
      if (!playing) return;
      // The browser's frame timestamp can predate play() or seek() after a long task.
      const next = Math.max(time, clamp((timestamp - base) / 1000));
      update(next);
      if (next >= deps.duration) {
        playing = false;
        handle = null;
        return;
      }
      schedule();
    });
  };

  return {
    play() {
      if (playing) return;
      if (time >= deps.duration) update(0);
      playing = true;
      base = deps.scheduler.now() - time * 1000;
      schedule();
    },
    pause() {
      playing = false;
      if (handle !== null) {
        deps.scheduler.cancel(handle);
        handle = null;
      }
    },
    seek(value: number) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new TimelineError('ANIM-E002', 'Seek time must be a finite number');
      }
      const next = clamp(value);
      if (next === time) return;
      update(next);
      if (playing) base = deps.scheduler.now() - next * 1000;
    },
    get playing() {
      return playing;
    },
    get time() {
      return time;
    },
  };
}

function validateScheduler(value: unknown): asserts value is Scheduler {
  if (typeof value !== 'object' || value === null) {
    throw new TimelineError('ANIM-E001', 'Timeline scheduler must be an object');
  }
  const scheduler = value as { now?: unknown; request?: unknown; cancel?: unknown };
  if (
    typeof scheduler.now !== 'function' ||
    typeof scheduler.request !== 'function' ||
    typeof scheduler.cancel !== 'function'
  ) {
    throw new TimelineError(
      'ANIM-E001',
      'Timeline scheduler must implement now(), request(), and cancel()',
    );
  }
}
