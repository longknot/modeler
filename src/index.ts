export type { HeightMap, HeightMaps } from './geometry/height-map.js';
export {
  compileGeometry,
  compileGeometryAsync,
  createModeler,
  createModelerAsync,
  ModelerError,
  type Anchor,
  type AsyncModelerOptions,
  type AsyncModelerView,
  type ProjectionOptions,
  type CameraInput,
  type CameraPose,
  type CameraView,
  type CompileGeometryOptions,
  type CompileGeometryResult,
  type CompileResult,
  type Diagnostic,
  type ModelerOptions,
  type SolidKernel,
  type ManifoldLoader,
  type ModelerView,
  type ModuleResolver,
  type LiveValue,
  type Quaternion,
  type ParamMetadata,
  type ParamValue,
  type Params,
  type Scheduler,
  type ShaderSources,
  type ShaderUniforms,
  type ScreenPoint,
  type ScreenRay,
  type WorldPlane,
} from './api/index.js';
export {
  attachOrbitControls,
  CameraError,
  type OrbitControlsOptions,
  type Vec3,
} from './camera/index.js';
export { ExportError, exportGLB } from './export/index.js';
export { RenderError } from './render/index.js';

export const VERSION = '0.7.0';

export type { GeometryBuffers, AnalyticPrimitive, BallPrimitive } from './geometry/index.js';

export type { Displacement, MaterialPatch, SurfaceMaterial } from './materials/index.js';

export type { FontResource, FontResources } from './fonts/types.js';

export {
  parseMesh,
  snapshotMeshResources,
  MeshError,
  type MeshData,
  type MeshFormat,
  type MeshResources,
  type MeshParseResult,
  type MeshDiagnostic,
} from './meshes/index.js';

export type { PlanarReflectionOptions, ShadowOptions } from './render/types.js';
export {
  attachFirstPersonControls,
  type FirstPersonControlsOptions,
} from './camera/first-person.js';

export {
  createSurfaceIndex,
  type SurfaceIndex,
  type SurfaceHit,
  type RaycastHit,
  type RaycastOptions,
  type ClosestPointOptions,
} from './api/surface.js';

export { compileModel } from './api/compiled-model.js';
export type {
  CompileModelOptions,
  SampleOptions,
  AttachOptions,
  AsyncAttachOptions,
  AttachedView,
  AsyncAttachedView,
  CompileModelResult,
  ModelResult,
  CompiledModel,
  ModelSurface,
  TrackFrame,
  ModelTrack,
} from './api/types.js';
