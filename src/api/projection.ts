import { DEFAULT_FAR, DEFAULT_NEAR, type Vec3, perspective } from '../camera/index.js';
import { addScaled, cross, dot, scale } from '../math/vectors.js';
import { ModelerError } from './errors.js';
import type { ProjectionOptions, ScreenPoint, ScreenRay, WorldPlane } from './types.js';

export const defaultLens = { near: DEFAULT_NEAR, far: DEFAULT_FAR } as const;
export type Lens = ProjectionOptions & Required<Pick<ProjectionOptions, 'near' | 'far'>>;

export function patchLens(current: Lens, options: ProjectionOptions): Lens {
  const keys = Reflect.ownKeys(options);
  if (!keys.length) return current;
  const next = { ...current };
  for (const key of keys) {
    if (key !== 'fov' && key !== 'near' && key !== 'far')
      throw new ModelerError('API-E004', 'Unknown projection option');
    const value = options[key];
    if (typeof value !== 'number' || !Number.isFinite(value))
      throw new ModelerError('API-E004', `Expected a finite projection ${key}`);
    if (key === 'fov' && (value < 1 || value > 179))
      throw new ModelerError('API-E004', 'Expected a vertical field of view of 1 to 179 degrees');
    next[key] = value;
  }
  if (next.near !== current.near || next.far !== current.far) {
    const { near, far } = next;
    const near32 = Math.fround(near);
    const far32 = Math.fround(far);
    if (near32 <= 0 || near32 >= far32 || !Number.isFinite(far32))
      throw new ModelerError('API-E004', 'Expected clipping distances 0 < near < far in Float32');
    // A rounded depth slope of -1 puts the far plane at infinity.
    const m = perspective(Math.PI / 2, 1, near, far);
    if (!m.every(Number.isFinite) || (m[10] ?? 0) >= -1 || (m[14] ?? 0) >= 0)
      throw new ModelerError('API-E004', 'Clipping range exceeds Float32 perspective precision');
  }
  return next;
}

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
