import type { CameraPose, Frame, Vec3 } from '../ir/index.js';
import { fromBasis, normalizeQuat, rotateVector } from '../math/quaternions.js';
import { cross, normalize, subtract } from '../math/vectors.js';
import { fail } from './errors.js';

export function cameraFromSample(name: string, sample: Frame | null): CameraPose {
  if (sample === null) fail('CAM-E002', `Camera rule "${name}" produced no frames`, name);
  if (!sample.position.every((value) => Number.isFinite(value)))
    fail('CAM-E002', `Camera rule "${name}" produced a non-finite position`, name);
  const orientation = normalizeQuat(sample.orientation);
  if (orientation === null)
    fail('CAM-E002', `Camera rule "${name}" produced an invalid orientation`, name);
  return { position: [...sample.position] as unknown as Vec3, orientation };
}

export function targetFromSample(name: string, sample: Frame | null): Vec3 {
  if (sample === null) fail('CAM-E002', `Target rule "${name}" produced no frames`, name);
  if (!sample.position.every((value) => Number.isFinite(value)))
    fail('CAM-E002', `Target rule "${name}" produced a non-finite position`, name);
  return [...sample.position] as unknown as Vec3;
}

export function resolveCameraTarget(pose: CameraPose, target: Vec3): CameraPose {
  const forward = normalize(subtract(target, pose.position));
  const upHint = normalize(rotateVector(pose.orientation, [0, 1, 0]));
  if (forward === null || upHint === null) {
    fail('CAM-E002', 'Camera target produces a degenerate direction');
  }
  const right = normalize(cross(upHint, forward));
  if (right === null) {
    fail('CAM-E002', 'Camera target up is parallel to the view direction');
  }
  const up = normalize(cross(forward, right));
  if (up === null) {
    fail('CAM-E002', 'Camera target produces a degenerate up');
  }
  return {
    position: pose.position,
    orientation: fromBasis(right, up, forward),
    target: [...target] as unknown as Vec3,
  };
}
