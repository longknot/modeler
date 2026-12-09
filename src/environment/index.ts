/** Top-to-bottom, row-major, interleaved linear RGB radiance. */
export interface EnvironmentImage {
  readonly width: number;
  readonly height: number;
  readonly pixels: Float32Array;
}
export interface EnvironmentMap extends EnvironmentImage {
  readonly intensity?: number;
  readonly rotation?: number;
}
export interface AcceptedEnvironmentMap extends EnvironmentImage {
  readonly intensity: number;
  readonly rotation: number;
}

export function validateEnvironmentDimensions(width: number, height: number): void {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 4096 ||
    height > 4096 ||
    width * height > 4194304
  )
    throw Error('Environment dimensions exceed 4096 per axis or 4194304 pixels');
}

/** Shared CPU validation; callers translate failures to their own diagnostic codes. */
export function snapshotEnvironmentMap(value: EnvironmentMap): AcceptedEnvironmentMap {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some(
      (key) => !['width', 'height', 'pixels', 'intensity', 'rotation'].includes(key),
    )
  )
    throw Error('Invalid environment map shape');
  const { width, height, pixels, intensity = 1, rotation = 0 } = value;
  validateEnvironmentDimensions(width, height);
  if (
    !(pixels instanceof Float32Array) ||
    pixels.length !== width * height * 3 ||
    !pixels.every((v) => Number.isFinite(v) && v >= 0 && v <= 1e6)
  )
    throw Error('Environment pixels must be finite linear RGB in [0, 1000000]');
  if (
    typeof intensity !== 'number' ||
    !Number.isFinite(intensity) ||
    intensity < 0 ||
    intensity > 1000 ||
    typeof rotation !== 'number' ||
    !Number.isFinite(rotation)
  )
    throw Error('Invalid environment intensity or rotation');
  const turn = 2 * Math.PI;
  return {
    width,
    height,
    pixels: pixels.slice(),
    intensity,
    rotation: ((rotation % turn) + turn) % turn,
  };
}
