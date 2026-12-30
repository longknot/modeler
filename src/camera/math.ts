import type { CameraPose, Quat } from '../ir/index.js';
import { axisAngle, multiply, normalizeQuat, rotateVector } from '../math/quaternions.js';
import { cross, dot, normalize, subtract } from '../math/vectors.js';
import { CameraError, type CameraView, type Vec3 } from './types.js';

const DEGREES = Math.PI / 180;

export const DEFAULT_YAW = 0;
export const DEFAULT_PITCH = 0;
export const DEFAULT_DISTANCE = 10;
export const DEFAULT_TARGET: Vec3 = [0, 0, 0];
export const DEFAULT_FOV = 40 * DEGREES;
export const DEFAULT_NEAR = 0.01;
export const DEFAULT_FAR = 20000;
/** Legacy compatibility value; quaternion interaction has no pole limit. */
export const PITCH_LIMIT = Math.PI / 2 - 0.01;
export const MIN_DISTANCE = 0.1;
export const MAX_DISTANCE = 10000;

export function createDefaultCamera(): CameraView {
  return {
    yaw: DEFAULT_YAW,
    pitch: DEFAULT_PITCH,
    distance: DEFAULT_DISTANCE,
    target: [...DEFAULT_TARGET] as Vec3,
    fov: DEFAULT_FOV,
    near: DEFAULT_NEAR,
    far: DEFAULT_FAR,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeYaw(yaw: number): number {
  const turn = Math.PI * 2;
  return ((((yaw + Math.PI) % turn) + turn) % turn) - Math.PI;
}

export function orbitCamera(camera: CameraView, dx: number, dy: number): CameraView {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return copyCamera(camera);
  const yaw = -(dx % 2) * Math.PI;
  const pitch = -(dy % 2) * Math.PI;
  const delta = multiply(axisAngle('y', yaw), axisAngle('x', pitch));
  const rotation = normalizeQuat(multiply(orbitRotation(camera), delta));
  if (rotation === null) throw new CameraError('CAM-E002', 'Invalid orbit rotation');
  return {
    ...copyCamera(camera),
    rotation,
    yaw: normalizeYaw(camera.yaw + yaw),
    pitch: normalizeYaw(camera.pitch + pitch),
  };
}

export function zoomCamera(camera: CameraView, delta: number): CameraView {
  if (!Number.isFinite(delta)) return copyCamera(camera);
  const distance = clamp(camera.distance * Math.exp(delta), MIN_DISTANCE, MAX_DISTANCE);
  return {
    ...copyCamera(camera),
    distance,
  };
}

export function copyCamera(camera: CameraView): CameraView {
  const pan = storedPan(camera);
  const rotation = storedRotation(camera);
  return {
    ...camera,
    target: [...camera.target] as Vec3,
    ...(pan === undefined ? {} : { pan: [...pan] as Vec3 }),
    ...(rotation === undefined ? {} : { rotation: [...rotation] as Quat }),
  };
}

export function eyePosition(camera: CameraView): Vec3 {
  if (camera.rotation !== undefined || camera.pan !== undefined)
    return composeCameraPose(hostPose(camera), camera).position;
  const cosPitch = Math.cos(camera.pitch);
  return [
    camera.target[0] + camera.distance * cosPitch * Math.sin(camera.yaw),
    camera.target[1] + camera.distance * Math.sin(camera.pitch),
    camera.target[2] + camera.distance * cosPitch * Math.cos(camera.yaw),
  ];
}

export function lookAt(eye: Vec3, target: Vec3, up: Vec3): Float32Array {
  return lookAlong(eye, subtract(target, eye), up);
}

function lookAlong(eye: Vec3, direction: Vec3, up: Vec3): Float32Array {
  const forward = normalize(direction) ?? [0, 0, 0];
  const side = normalize(cross(forward, up)) ?? [0, 0, 0];
  const correctedUp = cross(side, forward);
  return Float32Array.from([
    side[0],
    correctedUp[0],
    -forward[0],
    0,
    side[1],
    correctedUp[1],
    -forward[1],
    0,
    side[2],
    correctedUp[2],
    -forward[2],
    0,
    -dot(side, eye),
    -dot(correctedUp, eye),
    dot(forward, eye),
    1,
  ]);
}

export function perspective(fov: number, aspect: number, near: number, far: number): Float32Array {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const focal = 1 / Math.tan(fov / 2);
  const depth = 1 / (near - far);
  return Float32Array.from([
    focal / safeAspect,
    0,
    0,
    0,
    0,
    focal,
    0,
    0,
    0,
    0,
    (far + near) * depth,
    -1,
    0,
    0,
    2 * far * near * depth,
    0,
  ]);
}

export function multiplyMat4(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column += 1) {
    const offset = column * 4;
    for (let row = 0; row < 4; row += 1) {
      out[offset + row] =
        matrixValue(a, row) * matrixValue(b, offset) +
        matrixValue(a, 4 + row) * matrixValue(b, offset + 1) +
        matrixValue(a, 8 + row) * matrixValue(b, offset + 2) +
        matrixValue(a, 12 + row) * matrixValue(b, offset + 3);
    }
  }
  return out;
}

export function viewProjection(camera: CameraView, aspect: number): Float32Array {
  if (camera.rotation !== undefined || camera.pan !== undefined)
    return cameraFrame(camera, aspect).viewProjection;
  const eye = eyePosition(camera);
  const view = lookAt(eye, camera.target, [0, 1, 0]);
  const projection = perspective(camera.fov, aspect, camera.near, camera.far);
  return multiplyMat4(projection, view);
}

export function cameraFrame(
  camera: CameraView,
  aspect: number,
): { readonly viewProjection: Float32Array; readonly cameraPosition: Vec3 } {
  if (camera.rotation !== undefined || camera.pan !== undefined)
    return sceneCameraFrame(hostPose(camera), camera, aspect);
  return {
    viewProjection: viewProjection(camera, aspect),
    cameraPosition: eyePosition(camera),
  };
}

export function cameraPoseFrame(
  pose: CameraPose,
  fov: number,
  aspect: number,
  near: number,
  far: number,
): { readonly viewProjection: Float32Array; readonly cameraPosition: Vec3 } {
  if (!pose.position.every((value) => Number.isFinite(value))) {
    throw new CameraError('CAM-E002', 'Camera pose has a non-finite position');
  }
  const orientation = normalizeQuat(pose.orientation);
  if (orientation === null) {
    throw new CameraError('CAM-E002', 'Camera pose has an invalid orientation');
  }
  const forward = normalize(rotateVector(orientation, [0, 0, 1]));
  const up = normalize(rotateVector(orientation, [0, 1, 0]));
  if (forward === null || up === null) {
    throw new CameraError('CAM-E002', 'Camera pose has a degenerate orientation');
  }
  const eye = pose.position;
  const target: Vec3 = [eye[0] + forward[0], eye[1] + forward[1], eye[2] + forward[2]];
  const view = lookAt(eye, target, up);
  return {
    viewProjection: multiplyMat4(perspective(fov, aspect, near, far), view),
    cameraPosition: eye,
  };
}

/** Direct host poses are already normalized. Avoid adding a unit step to a distant eye. */
export function worldCameraFrame(pose: CameraPose, camera: CameraView, aspect: number) {
  const view = lookAlong(
    pose.position,
    rotateVector(pose.orientation, [0, 0, 1]),
    rotateVector(pose.orientation, [0, 1, 0]),
  );
  const projection = perspective(camera.fov, aspect, camera.near, camera.far);
  return {
    viewProjection: multiplyMat4(projection, view),
    cameraPosition: [...pose.position] as Vec3,
  };
}

export function sceneCameraFrame(
  pose: CameraPose,
  camera: CameraView,
  aspect: number,
): { readonly viewProjection: Float32Array; readonly cameraPosition: Vec3 } {
  return cameraPoseFrame(
    composeCameraPose(pose, camera),
    camera.fov,
    aspect,
    camera.near,
    camera.far,
  );
}

function hostPose(camera: CameraView): CameraPose {
  return {
    position: [camera.target[0], camera.target[1], camera.target[2] + DEFAULT_DISTANCE],
    orientation: [0, 1, 0, 0],
    target: camera.target,
  };
}

function storedRotation(camera: CameraView): Quat | undefined {
  const stored = camera.rotation;
  if (
    stored !== undefined &&
    (!Array.isArray(stored) ||
      stored.length !== 4 ||
      !Array.from(stored).every(Number.isFinite) ||
      normalizeQuat(stored) === null)
  ) {
    throw new CameraError(
      'CAM-E002',
      'Orbit rotation must contain four finite components with quaternion norm greater than 1e-12',
    );
  }
  return stored;
}

function orbitRotation(camera: CameraView): Quat {
  const stored = storedRotation(camera);
  const raw =
    stored ??
    multiply(
      axisAngle('y', camera.yaw % (2 * Math.PI)),
      axisAngle('x', camera.pitch % (2 * Math.PI)),
    );
  const rotation = normalizeQuat(raw);
  if (rotation === null)
    throw new CameraError('CAM-E002', 'Orbit rotation has an invalid orientation');
  return rotation;
}

export function composeCameraPose(base: CameraPose | null, camera: CameraView): CameraPose {
  const pan = storedPan(camera);
  const pose = base ?? hostPose(camera);
  const pivot = pose.target ?? camera.target;
  if (!pivot.every(Number.isFinite)) {
    throw new CameraError('CAM-E002', 'Camera orbit pivot has a non-finite position');
  }
  const local = orbitRotation(camera);
  // Preserve authored frames exactly for a neutral interaction, independently
  // of the diagnostic counters retained for compatibility.
  if (
    local[0] === 0 &&
    local[1] === 0 &&
    local[2] === 0 &&
    Math.abs(local[3]) === 1 &&
    camera.distance === DEFAULT_DISTANCE
  ) {
    return translatedPose(pose, pan);
  }
  const orientation = normalizeQuat(pose.orientation);
  if (orientation === null)
    throw new CameraError('CAM-E002', 'Camera pose has an invalid orientation');
  const conjugate = [-orientation[0], -orientation[1], -orientation[2], orientation[3]] as const;
  const world = multiply(multiply(orientation, local), conjugate);
  const radius = rotateVector(world, subtract(pose.position, pivot));
  const zoom = camera.distance / DEFAULT_DISTANCE;
  const position: Vec3 = [
    pivot[0] + radius[0] * zoom,
    pivot[1] + radius[1] * zoom,
    pivot[2] + radius[2] * zoom,
  ];
  return translatedPose({ position, orientation: multiply(orientation, local) }, pan);
}

function matrixValue(matrix: Float32Array, index: number): number {
  return matrix[index] ?? 0;
}

function storedPan(camera: CameraView): Vec3 | undefined {
  const pan = camera.pan;
  if (
    pan !== undefined &&
    (!Array.isArray(pan) || pan.length !== 3 || !Array.from(pan).every(Number.isFinite))
  ) {
    throw new CameraError('CAM-E002', 'Pan must contain three finite components');
  }
  return pan;
}

function translatedPose(pose: CameraPose, pan: Vec3 | undefined): CameraPose {
  if (pan === undefined) return pose;
  const position: Vec3 = [
    pose.position[0] + pan[0],
    pose.position[1] + pan[1],
    pose.position[2] + pan[2],
  ];
  if (!position.every(Number.isFinite))
    throw new CameraError('CAM-E002', 'Panned camera position is non-finite');
  return { ...pose, position };
}

export function panCamera(
  camera: CameraView,
  pose: CameraPose | null,
  dx: number,
  dy: number,
  aspect: number,
): CameraView {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0))
    return copyCamera(camera);
  const base = pose ?? hostPose(camera);
  const effective = composeCameraPose(base, camera);
  const q = normalizeQuat(effective.orientation);
  if (q === null) throw new CameraError('CAM-E002', 'Invalid camera orientation');
  const radius = subtract(base.position, base.target ?? camera.target);
  const distance = Math.hypot(...radius) * (camera.distance / DEFAULT_DISTANCE);
  if (distance === 0) return copyCamera(camera);
  const height = 2 * distance * Math.tan(camera.fov / 2);
  const right = rotateVector(q, [-1, 0, 0]);
  const up = rotateVector(q, [0, 1, 0]);
  const old = storedPan(camera) ?? [0, 0, 0];
  const pan: Vec3 = [
    old[0] - dx * aspect * height * right[0] + dy * height * up[0],
    old[1] - dx * aspect * height * right[1] + dy * height * up[1],
    old[2] - dx * aspect * height * right[2] + dy * height * up[2],
  ];
  if (
    !pan.every(Number.isFinite) ||
    !pan.every((v, i) => Number.isFinite((effective.position[i] ?? 0) - (old[i] ?? 0) + v))
  )
    return copyCamera(camera);
  return { ...copyCamera(camera), pan };
}
