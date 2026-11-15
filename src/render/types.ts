import type { GeometryBuffers } from '../geometry/index.js';

export { BONE_CAP } from '../geometry/index.js';
export const MAX_LIGHTS = 4;

export interface ShaderSources {
  readonly vertex: string;
  readonly fragment: string;
}

export interface RenderLight {
  readonly position: readonly [number, number, number];
  readonly color: readonly [number, number, number];
}

export interface RenderFrame {
  readonly viewProjection: Float32Array;
  readonly bones?: readonly Float32Array[];
  readonly cameraPosition?: readonly [number, number, number];
  readonly lights?: readonly RenderLight[];
}

export interface WebGL2BackendOptions {
  readonly shaders?: ShaderSources;
}

export class RenderError extends Error {
  readonly code: string;
  readonly log: string | undefined;

  constructor(code: string, message: string, log?: string) {
    super(message);
    this.name = 'RenderError';
    this.code = code;
    this.log = log;
  }
}

export interface RenderBackend {
  resize(width: number, height: number, dpr: number): void;
  upload(buffers: GeometryBuffers): void;
  render(frame: RenderFrame): void;
  isAvailable(): boolean;
  capturePixels(width: number, height: number): Promise<Uint8Array>;
  dispose(): void;
}
