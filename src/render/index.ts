export {
  BONE_CAP,
  MAX_LIGHTS,
  RenderError,
  type BackendCapabilities,
  type BackendOptions,
  type DescribedRenderBackend,
  type RenderBackend,
  type RenderFeature,
  type RenderMode,
  type RenderTechnology,
  type RenderFrame,
  type RenderLight,
  type ShaderSources,
  type WebGL2BackendOptions,
  type WebGPUBackendOptions,
} from './types.js';
export { DEFAULT_SHADERS } from './shaders.js';
export type { EnvironmentImage, EnvironmentMap } from '../environment/index.js';

export { createWebGL2Backend } from './webgl2.js';
export { createWebGPUBackend } from './webgpu.js';
export { DEFAULT_WEBGPU_SHADER } from './webgpu-shaders.js';

export type { GeometryBuffers, AnalyticPrimitive, BallPrimitive } from '../geometry/index.js';
export {
  createWebGPUPathTracerBackend,
  type WebGPUPathTracerOptions,
  type WebGPUPathTracerBackend,
  type PathTracerProgress,
  type PathTracerPhotonMappingOptions,
  type PathTracerPhotonMappingStats,
  type PathTracerReflectionSamplingOptions,
  type PathTracerIndirectLightingOptions,
  type PathTracerIndirectLightingStats,
} from './pathtracer/backend.js';

export {
  snapshotTextureImages,
  textureMipmaps,
  type TextureImage,
  type TextureImages,
} from './texture-images.js';

export type { PlanarReflectionOptions, ShadowOptions } from './types.js';
