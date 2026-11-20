import { TIMING_BATCH_SIZE } from './timing.js';

export const MAX_BATCH_SAMPLES = 8;
export const WORK_BUDGET_MS = 50;
export const PREVIEW_INTERVAL_MS = 50;

export const MAP_WORK_BUDGET_MS = 20;
export const MAX_MAP_BATCH_CHUNKS = 16;

function boundedBatchSize(
  completed: number,
  target: number,
  previous: number,
  unitMs: number,
  adaptive: boolean,
  budgetMs: number,
  maximum: number,
): number {
  const estimated =
    adaptive && completed > 0 && Number.isFinite(unitMs) && unitMs > 0
      ? Math.max(1, Math.floor(budgetMs / unitMs))
      : 1;
  return Math.min(
    estimated,
    previous * 2,
    maximum,
    target - completed,
    TIMING_BATCH_SIZE - (completed % TIMING_BATCH_SIZE),
  );
}
export function batchSize(
  completed: number,
  target: number,
  previous: number,
  sampleMs: number,
  adaptive: boolean,
): number {
  return boundedBatchSize(
    completed,
    target,
    previous,
    sampleMs,
    adaptive,
    WORK_BUDGET_MS,
    MAX_BATCH_SAMPLES,
  );
}
export function mapBatchSize(
  completed: number,
  target: number,
  previous: number,
  chunkMs: number,
  adaptive: boolean,
): number {
  return boundedBatchSize(
    completed,
    target,
    previous,
    chunkMs,
    adaptive,
    MAP_WORK_BUDGET_MS,
    MAX_MAP_BATCH_CHUNKS,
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
