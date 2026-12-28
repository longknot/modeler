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
  /** Sixteen vec4 slots in ASCII name order for interactive raster shaders. */
  readonly shaderInputs?: Float32Array;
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

/** Opt-in soft shadows for built-in raster shaders. Omit shadows or pass false to disable. */
export interface ShadowOptions {
  /** Footprints on a horizontal floor (default) or per-light occlusion between surfaces. */
  readonly mode?: 'contact' | 'pcss';
  /** Attenuation in [0, 1], default 0.8. Zero skips the pass. */
  readonly strength?: number;
  /** Contact filter width or PCSS light radius multiplier in [0, 1], default 0.6. */
  readonly softness?: number;
  /** Square map size in pixels per face, default 512. */
  readonly resolution?: 128 | 256 | 512 | 1024;
  /** Contact receiver Y in world coordinates, default 0. Does not add a floor. */
  readonly ground?: number;
  /** Optional fixed contact area [centerX, centerZ, width] in world coordinates. */
  readonly bounds?: readonly [number, number, number];
  /** Contact casters, default all. Moving excludes bone zero. */
  readonly casters?: 'all' | 'moving';
}

export interface PlanarReflectionOptions {
  /** World plane [nx,ny,nz,d]. The positive side is reflected. Defaults to y=0. */
  readonly plane?: readonly [number, number, number, number];
  /** Linear size relative to the output, .125 through 1. Default .5. */
  readonly resolutionScale?: number;
  readonly roughness?: number;
  readonly strength?: number;
}
export interface RasterEffectOptions {
  readonly planarReflection?: false | PlanarReflectionOptions;
  /** Trusted full-screen postProcess function in the backend's shader language. */
  readonly postShader?: string;
  /** Named top-first RGBA8 data maps, sampled without sRGB conversion. */
  readonly auxiliaryImages?: import('./texture-images.js').TextureImages;
}
export interface WebGL2BackendOptions extends BackendOptions, RasterEffectOptions {
  readonly shadows?: false | ShadowOptions;
  /** Use studio lighting for surfaces, including named base-color textures. */
  readonly materialPreview?: boolean;
  /** Linear RGB panorama. Incompatible with studio lighting and custom GLSL. */
  readonly environmentMap?: EnvironmentMap;
  /** Named images alone select Phong shading. */
  readonly images?: import('./texture-images.js').TextureImages;
  readonly shaderLanguage?: 'glsl-es-300';
  /** GLSL ES 3.00 shadeSurface definition (SPEC-1080). */
  readonly surfaceShader?: string;
  readonly shaders?: ShaderSources;
}

export interface WebGPUBackendOptions extends BackendOptions, RasterEffectOptions {
  readonly shadows?: false | ShadowOptions;
  /** Use studio lighting for images. Incompatible with HDR maps and custom WGSL. */
  readonly materialPreview?: boolean;
  /** Raster coverage samples per pixel for preview and capture. Defaults to 4. */
  readonly sampleCount?: 1 | 4;
  readonly images?: import('./texture-images.js').TextureImages;
  readonly environmentMap?: EnvironmentMap;
  readonly shaderLanguage?: 'wgsl';
  /** WGSL shadeSurface definition (SPEC-1080). */
  readonly surfaceShader?: string;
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
