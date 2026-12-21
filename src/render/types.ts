import type { EnvironmentMap } from '../environment/index.js';
import type { GeometryBuffers } from '../geometry/index.js';

export { BONE_CAP } from '../geometry/index.js';
export const MAX_LIGHTS = 4;

export interface ShaderSources {
  readonly vertex: string;
  readonly fragment: string;
}

export interface RenderLight {
  /** Spherical emitter radius; absent means point light. */
  readonly radius?: number;
  readonly position: readonly [number, number, number];
  readonly color: readonly [number, number, number];
}

export interface RenderFrame {
  /** Sample time in seconds. Raster shaders default to zero. */
  readonly time?: number;
  readonly viewProjection: Float32Array;
  readonly bones?: readonly Float32Array[];
  readonly cameraPosition?: readonly [number, number, number];
  readonly lights?: readonly RenderLight[];
}

export type RenderTechnology = 'webgl2' | 'webgpu' | 'custom';
export type RenderMode = 'raster' | 'hybrid' | 'path-traced' | 'custom';
export type RenderFeature = 'shadows' | 'ambient-occlusion' | 'reflections' | 'progressive';

export interface BackendCapabilities {
  /** Capacity including identity zero; absent means32. */
  readonly maxBones?: number;
  readonly supportedMaterialModels?: readonly string[];
  readonly supportedMaterialTextures?: boolean;
  readonly contractVersion: 1;
  readonly technology: RenderTechnology;
  readonly mode: RenderMode;
  readonly supportedFeatures: readonly RenderFeature[];
  readonly enabledFeatures: readonly RenderFeature[];
}

export interface BackendOptions {
  readonly mode?: RenderMode;
  readonly features?: readonly RenderFeature[];
}

export interface WebGL2BackendOptions extends BackendOptions {
  /** Studio approximation for untextured surface materials. */
  readonly materialPreview?: boolean;
  /** Opt into Phong base-color materials and named images with the built-in shader. */
  readonly images?: import('./texture-images.js').TextureImages;
  readonly shaderLanguage?: 'glsl-es-300';
  readonly shaders?: ShaderSources;
}

export interface WebGPUBackendOptions extends BackendOptions {
  /** Raster coverage samples per pixel for preview and capture. Defaults to 4. */
  readonly sampleCount?: 1 | 4;
  readonly images?: import('./texture-images.js').TextureImages;
  readonly environmentMap?: EnvironmentMap;
  readonly shaderLanguage?: 'wgsl';
  readonly shader?: string;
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
  getCapabilities?(): BackendCapabilities;
  resize(width: number, height: number, dpr: number): void;
  upload(buffers: GeometryBuffers): void;
  /** Optional ordered immutable parts. Changed contents require a new outer object. */
  uploadParts?(parts: readonly GeometryBuffers[]): void;
  render(frame: RenderFrame): void;
  isAvailable(): boolean;
  capturePixels(width: number, height: number): Promise<Uint8Array>;
  dispose(): void;
}

export interface DescribedRenderBackend extends RenderBackend {
  getCapabilities(): BackendCapabilities;
}
