// Redirect only buffers.ts's import during this spike. Count even unsuccessful
// attempts, and distinguish proposing new diagonals from passing the final audit.
import { repairDiagonals as original } from '../../src/geometry/solids/diagonals.ts';
export let calls = 0;
export let proposals = 0;
export function repairDiagonals(...args) {
  calls++;
  const result = original(...args);
  if (result) proposals++;
  return result;
}
