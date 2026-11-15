import type { CameraView, Vec3 } from './types.js';

const DEGREES = Math.PI / 180;

export const DEFAULT_YAW = 0;
export const DEFAULT_PITCH = 0;
export const DEFAULT_DISTANCE = 10;
export const DEFAULT_TARGET: Vec3 = [0, 0, 0];
export const DEFAULT_FOV = 40 * DEGREES;
export const DEFAULT_NEAR = 0.01;
export const DEFAULT_FAR = 20000;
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
  return {
    ...camera,
    yaw: normalizeYaw(camera.yaw - dx * Math.PI),
    pitch: clamp(camera.pitch - dy * Math.PI, -PITCH_LIMIT, PITCH_LIMIT),
    target: [...camera.target] as Vec3,
  };
}

export function zoomCamera(camera: CameraView, delta: number): CameraView {
  if (!Number.isFinite(delta)) return copyCamera(camera);
  const distance = clamp(camera.distance * Math.exp(delta), MIN_DISTANCE, MAX_DISTANCE);
  return {
    ...camera,
    distance,
    target: [...camera.target] as Vec3,
  };
}

export function copyCamera(camera: CameraView): CameraView {
  return { ...camera, target: [...camera.target] as Vec3 };
}

export function eyePosition(camera: CameraView): Vec3 {
  const cosPitch = Math.cos(camera.pitch);
  return [
    camera.target[0] + camera.distance * cosPitch * Math.sin(camera.yaw),
    camera.target[1] + camera.distance * Math.sin(camera.pitch),
    camera.target[2] + camera.distance * cosPitch * Math.cos(camera.yaw),
  ];
}

export function lookAt(eye: Vec3, target: Vec3, up: Vec3): Float32Array {
  const forward = normalizeVec3(subtract(target, eye));
  const side = normalizeVec3(cross(forward, up));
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
  const eye = eyePosition(camera);
  const view = lookAt(eye, camera.target, [0, 1, 0]);
  const projection = perspective(camera.fov, aspect, camera.near, camera.far);
  return multiplyMat4(projection, view);
}

export function cameraFrame(
  camera: CameraView,
  aspect: number,
): { readonly viewProjection: Float32Array; readonly cameraPosition: Vec3 } {
  return {
    viewProjection: viewProjection(camera, aspect),
    cameraPosition: eyePosition(camera),
  };
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalizeVec3(value: Vec3): Vec3 {
  const size = Math.sqrt(dot(value, value));
  if (!Number.isFinite(size) || size === 0) return [0, 0, 0];
  return [value[0] / size, value[1] / size, value[2] / size];
}

function matrixValue(matrix: Float32Array, index: number): number {
  return matrix[index] ?? 0;
}
