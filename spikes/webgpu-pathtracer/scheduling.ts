import { TIMING_BATCH_SIZE } from './timing.js';

export const MAX_BATCH_SAMPLES = 8;
export const WORK_BUDGET_MS = 50;
export const PREVIEW_INTERVAL_MS = 50;

export function batchSize(
  completed: number,
  target: number,
  previous: number,
  sampleMs: number,
  adaptive: boolean,
): number {
  const estimated =
    adaptive && completed > 0 && Number.isFinite(sampleMs) && sampleMs > 0
      ? Math.max(1, Math.floor(WORK_BUDGET_MS / sampleMs))
      : 1;
  return Math.min(
    estimated,
    previous * 2,
    MAX_BATCH_SAMPLES,
    target - completed,
    TIMING_BATCH_SIZE - (completed % TIMING_BATCH_SIZE),
  );
}

export function shouldPresent(
  completed: number,
  count: number,
  target: number,
  elapsedSincePreviewMs: number,
  predictedWorkMs: number,
  adaptive: boolean,
): boolean {
  return (
    !adaptive ||
    completed === 0 ||
    completed + count === target ||
    elapsedSincePreviewMs + predictedWorkMs >= PREVIEW_INTERVAL_MS
  );
}
