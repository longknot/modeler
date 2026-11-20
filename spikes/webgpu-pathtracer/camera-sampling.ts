// Spike-only camera budget/packing. Grid placement lives in cameraSampleOffset (WGSL).
export const CAMERA_SAMPLES = [1, 4, 9, 16] as const;
export const MAX_CAMERA_SAMPLES = 16;
export function validateCameraSamples(count: number): void {
  if (!(CAMERA_SAMPLES as readonly number[]).includes(count))
    throw new Error('Camera samples must be 1, 4, 9 or 16');
}
export function cameraFlags(flags: number, count: number, index: number): number {
  validateCameraSamples(count);
  if (!Number.isInteger(index) || index < 0 || index >= count)
    throw new Error('Invalid camera sample');
  return (flags & 255) | (Math.sqrt(count) << 8) | (index << 12);
}
export function cameraOffset(count: number, index: number): [number, number] {
  cameraFlags(0, count, index);
  const grid = Math.sqrt(count);
  return [((index % grid) + 0.5) / grid, (Math.floor(index / grid) + 0.5) / grid];
}
