import type { GeometryBuffers } from '../geometry/index.js';
import { type SurfaceHit, indexTriangles } from '../geometry/surface.js';
import type { Vec3 } from '../ir/index.js';
import { dot } from '../math/vectors.js';
import { ModelerError } from './errors.js';
import type { ScreenRay } from './types.js';

export type { SurfaceHit };

export interface ClosestPointOptions {
  /** Inclusive upper bound in world units. Defaults to infinity. */
  readonly maxDistance?: number;
}
export interface RaycastOptions extends ClosestPointOptions {
  /** Inclusive lower bound in world units. Defaults to zero. */
  readonly minDistance?: number;
}
export interface RaycastHit extends SurfaceHit {
  readonly frontFacing: boolean;
}
export interface SurfaceIndex {
  /** Nearest two-sided intersection. The direction need not be normalized. */
  raycast(ray: ScreenRay, options?: RaycastOptions): RaycastHit | null;
  /** Unsigned distance to the surface, even inside a closed mesh. */
  closestPoint(point: Vec3, options?: ClosestPointOptions): SurfaceHit | null;
}

function check(valid: boolean, message: string): asserts valid {
  if (!valid) throw new ModelerError('API-E004', message);
}

function vector(v: Vec3, direction = false): Vec3 {
  check(
    Array.isArray(v) &&
      v.length === 3 &&
      Number.isFinite(v[0]) &&
      Number.isFinite(v[1]) &&
      Number.isFinite(v[2]),
    'Expected a finite surface query vector',
  );
  const [x, y, z] = v;
  const scale = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
  if (!direction) {
    check(Number.isFinite(Math.fround(scale)), 'Surface query point exceeds Float32 range');
    return [x, y, z];
  }
  check(scale > 0, 'Expected a nonzero ray direction');
  // Scale by a power of two to preserve exact component ratios for
  // parallelism tests, including directions near the binary64 limits.
  const unit = 2 ** Math.min(1023, Math.floor(Math.log2(scale)));
  return [x / unit, y / unit, z / unit];
}

function maximum(options: ClosestPointOptions) {
  check(
    options !== null && typeof options === 'object' && !Array.isArray(options),
    'Expected surface query options',
  );
  const { maxDistance = Number.POSITIVE_INFINITY } = options;
  check(typeof maxDistance === 'number' && maxDistance >= 0, 'Invalid maximum surface distance');
  return maxDistance;
}

export function validateRay(ray: ScreenRay, options: RaycastOptions = {}) {
  check(ray !== null && typeof ray === 'object' && !Array.isArray(ray), 'Expected a surface ray');
  const max = maximum(options);
  const { minDistance = 0 } = options;
  check(
    Number.isFinite(minDistance) && minDistance >= 0 && minDistance <= max,
    'Invalid minimum ray distance',
  );
  const origin = vector(ray.origin);
  const direction = vector(ray.direction, true);
  return { origin, direction, minDistance, max };
}

export function validatePoint(point: Vec3, options: ClosestPointOptions = {}) {
  return { point: vector(point), max: maximum(options) };
}

/** Index one posed snapshot from compileGeometry or view.getGeometry. */
export function createSurfaceIndex(geometry: GeometryBuffers): SurfaceIndex {
  const positions = geometry?.positions;
  const bones = geometry?.bones;
  check(
    positions instanceof Float32Array &&
      positions.length % 12 === 0 &&
      positions.length / 12 < 0x20000000 &&
      bones instanceof Uint16Array &&
      bones.length * 4 === positions.length,
    'Expected complete surface triangles and bone bindings',
  );
  const copy = new Float32Array(positions);
  for (let i = 0; i < copy.length; i += 4) {
    check(
      Number.isFinite(copy[i]) &&
        Number.isFinite(copy[i + 1]) &&
        Number.isFinite(copy[i + 2]) &&
        copy[i + 3] === 1 &&
        bones[i / 4] === 0,
      'Expected finite posed surface vertices',
    );
  }
  const nearest = indexTriangles(copy);
  return {
    raycast(ray, options = {}) {
      const { origin, direction, minDistance, max } = validateRay(ray, options);
      const hit = nearest(origin, minDistance, max, direction);
      return hit && { ...hit, frontFacing: dot(hit.geometricNormal, direction) < 0 };
    },
    closestPoint(point, options = {}) {
      const checked = validatePoint(point, options);
      return nearest(checked.point, 0, checked.max);
    },
  };
}
