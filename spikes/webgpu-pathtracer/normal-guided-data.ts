import type { Bvh } from './bvh.js';
import { appendBallNormalMaps } from './normal-ball-data.js';
import { NORMAL_MAP_LIMIT, buildNormalMapData } from './normal-map-data.js';

export function validateGuidedBudget(budget: number) {
  if (![0, 1, 2, 4, 8].includes(budget))
    throw Error('Guided mirror budget must be 0, 1, 2, 4 or 8');
}

export function validateGuidedBalance(balance: number) {
  if (!Number.isFinite(balance) || balance < 0 || balance > 1)
    throw Error('Guided area balance must be in 0..1');
}
export function setGuidedBalance(config: Uint32Array<ArrayBuffer>, balance: number) {
  validateGuidedBalance(balance);
  new Float32Array(config.buffer, config.byteOffset, config.length)[10] = balance;
}

/** Same compact antipodal histogram, but mirror-only records on the existing BVH frontier. */
export function buildSpecularNormalMaps(
  packed: Float32Array,
  bvh: Bvh,
  size: number,
  extent: number,
  maxBytes = NORMAL_MAP_LIMIT,
) {
  const result = appendBallNormalMaps(
    packed,
    buildNormalMapData(packed, bvh, size, extent, maxBytes, true, 1),
    size,
    maxBytes,
  );
  result.config[11] = 768; // runtime material data + guided specular mode
  setGuidedBalance(result.config, 0.5);
  return result;
}
