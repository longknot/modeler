export type Vec3 = readonly [number, number, number];

export interface CameraView {
  readonly yaw: number;
  readonly pitch: number;
  readonly distance: number;
  readonly target: Vec3;
  readonly fov: number;
  readonly near: number;
  readonly far: number;
}

export interface OrbitControlsOptions {
  readonly orbitSensitivity?: number;
  readonly zoomSensitivity?: number;
  readonly minDistance?: number;
  readonly maxDistance?: number;
}

export class CameraError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'CameraError';
    this.code = code;
  }
}
