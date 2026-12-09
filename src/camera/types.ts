export type Vec3 = readonly [number, number, number];

export interface CameraView {
  /** Persistent world-space view translation from screen-space panning. */
  readonly pan?: Vec3;
  /** Canonical accumulated local orbit rotation; absent uses legacy yaw/pitch. */
  readonly rotation?: readonly [number, number, number, number];
  readonly yaw: number;
  readonly pitch: number;
  readonly distance: number;
  readonly target: Vec3;
  readonly fov: number;
  readonly near: number;
  readonly far: number;
}

export interface OrbitControlsOptions {
  readonly invertY?: boolean;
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
