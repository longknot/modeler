import type { Vec3 } from '../camera/types.js';
import { addScaled, cross, dot, scale } from '../math/vectors.js';
import { ModelerError } from './errors.js';
import type { ScreenPoint, ScreenRay, WorldPlane } from './types.js';

function check(value: boolean): asserts value {
  if (!value)
    throw new ModelerError(
      'API-E004',
      'Expected a usable viewport, finite coordinates and a nondegenerate camera or plane',
    );
}
function vector(v: Vec3): Vec3 {
  check(
    Array.isArray(v) &&
      v.length === 3 &&
      Number.isFinite(v[0]) &&
      Number.isFinite(v[1]) &&
      Number.isFinite(v[2]),
  );
  return v;
}

export class Projection {
  constructor(
    private readonly m: Float32Array,
    private readonly eye: Vec3,
    private readonly width: number,
    private readonly height: number,
  ) {
    check(
      width > 0 &&
        height > 0 &&
        Number.isFinite(width) &&
        Number.isFinite(height) &&
        m.every(Number.isFinite) &&
        dot(cross(this.row(0), this.row(1)), this.row(3)) !== 0,
    );
  }
  private row(i: number): Vec3 {
    return [this.m[i] as number, this.m[i + 4] as number, this.m[i + 8] as number];
  }
  project(point: Vec3): ScreenPoint | null {
    vector(point);
    const clip = (i: number) => dot(this.row(i), point) + (this.m[i + 12] as number);
    const w = clip(3);
    check(Number.isFinite(w));
    if (w <= 0) return null;
    const x = (clip(0) / w + 1) * 0.5 * this.width;
    const y = (1 - clip(1) / w) * 0.5 * this.height;
    const depth = (clip(2) / w + 1) * 0.5;
    check(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(depth));
    return {
      x,
      y,
      depth,
      visible: x >= 0 && x <= this.width && y >= 0 && y <= this.height && depth >= 0 && depth <= 1,
    };
  }
  ray(x: number, y: number): ScreenRay {
    check(Number.isFinite(x) && Number.isFinite(y));
    // Intersect the two planes clip.x = ndc.x * clip.w and
    // clip.y = ndc.y * clip.w. No far-plane subtraction or inverse needed.
    const forward = this.row(3);
    const a = addScaled(this.row(0), forward, 1 - 2 * (x / this.width));
    const b = addScaled(this.row(1), forward, 2 * (y / this.height) - 1);
    const axis = cross(a, b);
    const d = dot(axis, forward);
    check(Number.isFinite(d) && d !== 0);
    return {
      origin: [...vector(this.eye)],
      direction: vector(scale(axis, Math.sign(d) / Math.hypot(...axis))),
    };
  }
}
export function hitPlane(ray: ScreenRay, plane: WorldPlane): Vec3 | null {
  check(Number.isFinite(plane?.offset));
  const size = Math.hypot(...vector(plane.normal));
  check(size > 0 && Number.isFinite(size));
  const [x, y, z] = plane.normal;
  const n: Vec3 = [x / size, y / size, z / size];
  const divisor = dot(ray.direction, n);
  if (Math.abs(divisor) <= 1e-8) return null;
  const t = -(plane.offset / size + dot(ray.origin, n)) / divisor;
  check(Number.isFinite(t));
  return t < 0 ? null : vector(addScaled(ray.origin, ray.direction, t));
}
