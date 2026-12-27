export { planEdgeSplits, type SplitPlan } from './edge-splits.js';

export type SolidOperation = 'intersect' | 'union' | 'difference';

/** Select an outward fragment of A (0) or B (1). Reverse B on a cut wall. */
export function fragmentWinding(op: SolidOperation, source: 0 | 1, inside: boolean): -1 | 0 | 1 {
  if (op === 'intersect') return inside ? 1 : 0;
  if (op === 'difference' && source === 1) return inside ? -1 : 0;
  return inside ? 0 : 1;
}
