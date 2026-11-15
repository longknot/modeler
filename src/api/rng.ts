import type { Rng } from '../evaluator/index.js';

const INCREMENT = 0x6d2b79f5;
const UINT32_RANGE = 4294967296;

export function createMulberry32(): Rng {
  let state = 0;

  return {
    reset(seed: number): void {
      state = seed >>> 0;
    },
    next(): number {
      state = (state + INCREMENT) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
    },
  };
}
