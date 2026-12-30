import type { Displacement } from '../materials/index.js';
import { lerp } from '../math/vectors.js';

export const HEIGHT_MAP_LIMIT = 16;
export const HEIGHT_SAMPLE_LIMIT = 16777216;

/** Top-first scalar samples or opaque grayscale pixels, without gamma conversion. */
export interface HeightMap {
  readonly width: number;
  readonly height: number;
  readonly data: Float32Array | Uint8Array | Uint8ClampedArray;
}
export type HeightMaps = Readonly<Record<string, HeightMap>>;
interface ScalarMap extends HeightMap {
  readonly data: Float32Array;
}
type Samples = Readonly<Record<string, ScalarMap>>;

export class HeightError extends Error {
  readonly code = 'GEO-E012';
}

// Dynamic builds can reuse the private compile snapshot. Never cache host input.
const prepared = new WeakSet<HeightMaps>();
export function snapshotHeightMaps(input: HeightMaps): Samples {
  if (prepared.has(input)) return input as Samples;
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    (Object.getPrototypeOf(input) !== Object.prototype && Object.getPrototypeOf(input) !== null)
  )
    throw new HeightError('Expected a height map record');
  const names = Object.keys(input);
  if (names.length > HEIGHT_MAP_LIMIT) throw new HeightError('Too many height maps');
  const result: Record<string, ScalarMap> = Object.create(null);
  let available = HEIGHT_SAMPLE_LIMIT;
  for (const name of names) {
    const map = input[name];
    if (!name || name.length > 256 || !map) throw new HeightError('Invalid height map entry');
    const { width, height, data } = map;
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 2 ||
      height < 2 ||
      width * height > available
    )
      throw new HeightError(`Invalid or excessive dimensions for height map "${name}"`);
    const size = width * height;
    available -= size;
    const floats = data instanceof Float32Array;
    const bytes = data instanceof Uint8Array || data instanceof Uint8ClampedArray;
    const rgba = bytes && data.length === 4 * size;
    if ((!floats && !bytes) || (!rgba && data.length !== size))
      throw new HeightError(`Invalid sample format or length for height map "${name}"`);
    const samples = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      const offset = rgba ? 4 * i : i;
      const v = data[offset] as number;
      if (
        !Number.isFinite(v) ||
        (rgba && (data[offset + 1] !== v || data[offset + 2] !== v || data[offset + 3] !== 255))
      )
        throw new HeightError(
          `Expected finite samples or opaque grayscale for height map "${name}"`,
        );
      samples[i] = floats ? v : v / 255;
    }
    result[name] = { width, height, data: samples };
  }
  prepared.add(result);
  return result;
}

function interpolate(
  x: number,
  size: number,
  at: (i: number) => number,
  spline: boolean,
  wrap = false,
): number {
  const i = Math.floor(x);
  const t = x - i;
  const a = at(i);
  if (t === 0) return a;
  const b = at((i + 1) % size);
  if (!spline) return lerp(a, b, t);
  const before = i === 0 && !wrap ? 2 * a - b : at((i + size - 1) % size);
  const after = i + 2 >= size && !wrap ? 2 * b - a : at((i + 2) % size);
  const left = (b - before) / 2;
  const right = (after - a) / 2;
  const delta = b - a;
  return a + t * (left + t * (3 * delta - 2 * left - right + t * (left + right - 2 * delta)));
}

export function heightSampler(maps: Samples, settings: Displacement, spherical: boolean) {
  const map = maps[settings.image];
  if (!map) throw new HeightError(`Missing height map "${settings.image}"`);
  const { width, height, data } = map;
  const spline = settings.interpolation === 'spline';
  const means = new Map<number, number>();
  return (u: number, v: number, pole = false): number => {
    const col = spherical ? (u - Math.floor(u)) * width : Math.max(0, Math.min(1, u)) * (width - 1);
    const row = (1 - Math.max(0, Math.min(1, v))) * (height - 1);
    if (pole) {
      const offset = row * width;
      let mean = means.get(offset);
      if (mean === undefined) {
        let sum = 0;
        for (let i = 0; i < width; i++) sum += data[offset + i] as number;
        mean = sum / width;
        means.set(offset, mean);
      }
      return mean;
    }
    return interpolate(
      row,
      height,
      (y) => interpolate(col, width, (x) => data[y * width + x] as number, spline, spherical),
      spline,
    );
  };
}
