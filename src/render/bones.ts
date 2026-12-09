import { BONE_CAP } from '../geometry/constants.js';
import { RenderError } from './types.js';

export const DEFAULT_BONE_CAP = 32;
export function boneCapacity(capabilities?: { readonly maxBones?: number }): number {
  const value = capabilities?.maxBones;
  if (value === undefined) return DEFAULT_BONE_CAP;
  if (!Number.isInteger(value) || value < 1 || value > BONE_CAP)
    throw new RenderError('RND-E008', 'Invalid maxBones capability');
  return value;
}
export function storageBoneCapacity(
  limits: Pick<GPUSupportedLimits, 'maxBufferSize' | 'maxStorageBufferBindingSize'>,
  divisor = 64,
): number {
  const bytes = Math.min(limits.maxBufferSize, limits.maxStorageBufferBindingSize);
  const capacity = Math.min(BONE_CAP, Math.floor(bytes / divisor));
  return boneCapacity({ maxBones: capacity });
}
/** Validated palette packing; callers include prior high water to clear stale slots. */
export function packedBones(
  bones: readonly Float32Array[] | undefined,
  count = Math.max(1, bones?.length ?? 0),
): Float32Array<ArrayBuffer> {
  const data = new Float32Array(count * 16);
  bones?.forEach((matrix, index) => data.set(matrix, index * 16));
  return data;
}
export function requiredBones(bones: Uint16Array): number {
  let count = 1;
  for (const index of bones) count = Math.max(count, index + 1);
  return count;
}
