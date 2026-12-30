import type { Vec3 } from '../camera/types.js';
import {
  ORIENTATION_EPSILON,
  fromBasis,
  normalizeQuat,
  readQuaternion,
} from '../math/quaternions.js';
import { cross, subtract } from '../math/vectors.js';
import { ModelerError } from './errors.js';
import type { CameraInput, CameraPose } from './types.js';

function invalid(message: string): never {
  throw new ModelerError('API-E004', message);
}

function vector(v: Vec3, name: string): Vec3 {
  if (
    Array.isArray(v) &&
    v.length === 3 &&
    Object.hasOwn(v, 0) &&
    Object.hasOwn(v, 1) &&
    Object.hasOwn(v, 2)
  ) {
    const copy: Vec3 = [v[0], v[1], v[2]];
    if (copy.every(Number.isFinite)) return copy;
  }
  invalid(`Expected a finite camera ${name} vector`);
}

function unit(v: Vec3): Vec3 | null {
  const size = Math.hypot(...v);
  return Number.isFinite(size) && size > ORIENTATION_EPSILON
    ? [v[0] / size, v[1] / size, v[2] / size]
    : null;
}

export function readCamera(input: CameraInput): CameraPose {
  if (!input || typeof input !== 'object') invalid('Expected a camera pose');
  const { orientation, target, up } = input;
  const position = vector(input.position, 'position');
  if (!Number.isFinite(Math.fround(Math.hypot(...position))))
    invalid('Camera position exceeds Float32 range');
  if (orientation !== undefined) {
    if (target !== undefined || up !== undefined)
      invalid('Camera orientation cannot be combined with target or up');
    const q = readQuaternion(orientation);
    if (!q) invalid('Expected a nonzero camera quaternion');
    return { position, orientation: q };
  }
  if (target === undefined) invalid('Expected a camera target or orientation');
  const forward = unit(subtract(vector(target, 'target'), position));
  if (!forward) invalid('Camera target must define a direction from the eye');
  const hint = up === undefined ? ([0, 1, 0] as const) : unit(vector(up, 'up'));
  if (!hint) invalid('Expected a nonzero camera up vector');
  let x = unit(cross(hint, forward));
  if (!x && up === undefined) x = unit(cross([0, 0, 1], forward));
  if (!x) invalid('Camera up cannot be parallel to the viewing direction');
  // Rebuild X after the cross product to remove cancellation error near a pole.
  const y = unit(cross(forward, x));
  if (!y) invalid('Invalid camera basis');
  const q = normalizeQuat(fromBasis(cross(y, forward), y, forward));
  if (!q) invalid('Invalid camera basis');
  return { position, orientation: q };
}
