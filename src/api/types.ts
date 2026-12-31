import type { Scheduler } from '../animation/index.js';
import type { CameraView, Vec3 } from '../camera/types.js';
import type { FontResources } from '../fonts/types.js';
import type { HeightMaps } from '../geometry/height-map.js';
import type { GeometryBuffers } from '../geometry/index.js';
import type { ManifoldLoader, SolidKernel } from '../geometry/solids/kernel.js';
import type { LiveValue, ParamValue, Quat } from '../ir/types.js';
import type { ModuleResolver } from '../language/index.js';
import type { MeshResources } from '../meshes/index.js';
import type { RenderBackend, ShaderSources } from '../render/index.js';
import type { RasterEffectOptions } from '../render/types.js';
import type { SurfaceIndex } from './surface.js';

export type { SolidKernel, ManifoldLoader };
export type { Scheduler } from '../animation/index.js';
export type { Timeline } from '../animation/index.js';
export type { CameraView } from '../camera/types.js';
export type { ModuleResolver } from '../language/index.js';
export type { ShaderSources } from '../render/index.js';

export type { LiveValue, ParamValue, Quat as Quaternion } from '../ir/types.js';
export type Params = Readonly<Record<string, ParamValue>>;

export type AsyncModelerOptions = Omit<
  ModelerOptions,
  'element' | 'backend' | 'postShader' | 'surfaceShader' | 'shaders' | 'materialPreview'
> & {
  readonly postShader?: { readonly webgl2: string; readonly webgpu: string };
  readonly surfaceShader?: { readonly webgl2: string; readonly webgpu: string };
  readonly element: HTMLCanvasElement;
  readonly backend?: 'auto' | 'webgpu' | 'webgl2';
};
export type AsyncModelerView = ModelerView & { readonly technology: 'webgpu' | 'webgl2' };

export type ShaderUniforms = Readonly<Record<string, number | boolean | readonly number[]>>;
/** A partial perspective update. Clipping distances are in world units. */
export interface ProjectionOptions {
  /** Vertical field of view in degrees, from 1 to 179. */
  readonly fov?: number;
  readonly near?: number;
  readonly far?: number;
}

/** Absolute world pose. Local +Z is forward and +Y is up. */
export interface CameraPose {
  readonly position: Vec3;
  readonly orientation: Quat;
}
export type CameraInput =
  | {
      readonly position: Vec3;
      readonly target: Vec3;
      readonly up?: Vec3;
      readonly orientation?: never;
    }
  | (CameraPose & { readonly target?: never; readonly up?: never });

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
  readonly depth: number;
  readonly visible: boolean;
}
export interface ScreenRay {
  readonly origin: Vec3;
  readonly direction: Vec3;
}
export interface WorldPlane {
  readonly normal: Vec3;
  readonly offset: number;
}
export interface ModelerOptions extends RasterEffectOptions {
  /** Initial values define the types of app_NAME() accessors for raster hooks. */
  readonly uniforms?: ShaderUniforms;
  readonly solidKernel?: SolidKernel;
  readonly loadManifold?: ManifoldLoader;
  readonly shadows?: false | import('../render/types.js').ShadowOptions;
  /** Named top-first sRGB RGBA8 images for a library-created raster backend. */
  readonly images?: import('../render/texture-images.js').TextureImages;
  /** Linear RGB panorama for built-in raster lighting and background. */
  readonly environmentMap?: import('../environment/index.js').EnvironmentMap;
  readonly materialPreview?: boolean;
  readonly meshes?: MeshResources;
  /** Enable CPU displacement with named scalar height samples. */
  readonly heightMaps?: HeightMaps;
  readonly element?: HTMLElement;
  readonly fonts?: FontResources;
  readonly params?: Params;
  /** Trusted GLSL shadeSurface function for native studio materials. */
  readonly surfaceShader?: string;
  readonly shaders?: ShaderSources;
  readonly backend?: RenderBackend;
  readonly resolver?: ModuleResolver;
  readonly scheduler?: Scheduler;
}

export interface ParamMetadata {
  readonly live?: true;
  readonly name: string;
  readonly type: 'int' | 'float' | 'bool' | 'enum' | 'quaternion';
  readonly defaultValue: ParamValue;
  readonly min: number | null;
  readonly max: number | null;
  readonly items: readonly string[] | null;
}

export interface Diagnostic {
  readonly code: string;
  readonly message: string;
}

export type CompileResult =
  | { readonly ok: true; readonly diagnostics: [] }
  | { readonly ok: false; readonly diagnostics: Diagnostic[] };

export type CompileGeometryOptions = Pick<
  ModelerOptions,
  'params' | 'resolver' | 'fonts' | 'meshes' | 'heightMaps' | 'solidKernel' | 'loadManifold'
> & {
  readonly time?: number;
  /** Return isolated time-zero geometry for reached targets with these qualified names. */
  readonly captureProjectionTargets?: readonly string[];
};
/** Detached geometry and ordered anchors from one sample, or neither on failure. */
export type CompileGeometryResult =
  | {
      readonly ok: true;
      readonly geometry: GeometryBuffers;
      readonly anchors: readonly Anchor[];
      /** Present only when capture was requested. Unreached names are omitted. */
      readonly projectionTargets?: ReadonlyMap<string, GeometryBuffers>;
      readonly diagnostics: [];
    }
  | {
      readonly ok: false;
      readonly geometry: null;
      readonly anchors: null;
      readonly diagnostics: Diagnostic[];
    };

/** Detached world pose of one named invocation in the current evaluation. */
export interface Anchor {
  readonly name: string;
  /** Zero-based occurrence among placements with the same label. */
  readonly index: number;
  readonly position: Vec3;
  /** Unit quaternion in XYZW order. */
  readonly rotation: readonly [number, number, number, number];
  readonly scale: number;
  /** Column-major 4x4 transformation in model world space. */
  readonly matrix: Float32Array;
}

export interface ModelerView {
  readonly solidKernel: SolidKernel;
  compileAsync(source: string): Promise<CompileResult>;
  compile(source: string): CompileResult;
  play(): void;
  pause(): void;
  /** Defer ordinary rendering until the outermost matching endUpdate. */
  beginUpdate(): void;
  /** Close one update level and synchronously flush the final frame if dirty. */
  endUpdate(): void;
  /** Run a synchronous update scope. Returns the result without awaiting promises. */
  batch<T>(callback: () => T): T;
  seek(t: number): void;
  onProgress(cb: (current: number, total: number) => void): () => void;
  getParams(): readonly ParamMetadata[];
  getPresets(): Readonly<Record<string, Params>>;
  getParamValues(): Params;
  setParams(params: Params): void;
  /** Patch live pose operands at the current time without rebuilding geometry. */
  setLiveParams(patch: Readonly<Record<string, LiveValue>>): void;
  getLiveParams(): Readonly<Record<string, LiveValue>>;
  /** Override lens fields until resetCamera or the next successful compile. */
  setProjection(options: ProjectionOptions): void;
  setFov(degrees: number): void;
  setUniforms(patch: ShaderUniforms): void;
  /** Top-left local CSS pixels, with unclamped window depth. */
  project(point: Vec3): ScreenPoint | null;
  screenRay(x: number, y: number): ScreenRay;
  /** Intersect a forward ray with dot(normal, world) + offset = 0. */
  unprojectToPlane(x: number, y: number, plane: WorldPlane): Vec3 | null;
  /** Absolute pose override. Suspends orbit, pan and zoom until cleared or reset. */
  setCamera(input: CameraInput): void;
  /** Resume the current scene camera and saved interaction offsets. */
  clearCamera(): void;
  /** Detached resolved world pose, including any pending live edits. */
  getCameraPose(): CameraPose;
  /** Orbit interaction state and current lens. */
  getCamera(): CameraView;
  orbit(dx: number, dy: number): void;
  /** Pan by fractional viewport extents, positive right/down. */
  pan(dx: number, dy: number): void;
  zoom(delta: number): void;
  resetCamera(): void;
  resize(width: number, height: number, dpr?: number): void;
  /** Detached occurrences in evaluation order, optionally filtered by exact name. */
  getAnchors(name?: string): readonly Anchor[];
  /** Look up one occurrence, defaulting to the first. */
  getAnchor(name: string, index?: number): Anchor | null;
  /** Detached world-space triangles at the current pose. */
  getGeometry(): GeometryBuffers;
  /** Static binary glTF 2.0 at the current pose. */
  exportGLB(): Uint8Array;
  exportSTL(): Uint8Array;
  exportPNG(width: number, height: number): Promise<Blob>;
  dispose(): void;
}

export type CompileModelOptions = Omit<CompileGeometryOptions, 'time' | 'captureProjectionTargets'>;
export type SampleOptions = Pick<CompileGeometryOptions, 'time' | 'captureProjectionTargets'>;
export type AttachOptions = Omit<ModelerOptions, keyof CompileModelOptions>;
export type AsyncAttachOptions = Omit<AsyncModelerOptions, keyof CompileModelOptions>;
export type AttachedView = Omit<ModelerView, 'compile' | 'compileAsync' | 'setParams'>;
export type AsyncAttachedView = AttachedView & Pick<AsyncModelerView, 'technology'>;

export type CompileModelResult =
  | { readonly ok: true; readonly model: CompiledModel; readonly diagnostics: [] }
  | { readonly ok: false; readonly diagnostics: Diagnostic[] };
export type ModelResult<T> =
  | { readonly ok: true; readonly value: T; readonly diagnostics: [] }
  | { readonly ok: false; readonly diagnostics: Diagnostic[] };

/** Immutable compilation inputs with model-owned isolated definitions. */
export interface CompiledModel {
  readonly solidKernel: SolidKernel;
  /** Borrow the named time-zero mesh. The first spatial query builds its index. */
  surface(name: string): ModelResult<ModelSurface>;
  surfaceAsync(name: string): Promise<ModelResult<ModelSurface>>;
  /** Collect a rule or track expression with fresh selectors and seed zero. */
  track(name: string): ModelResult<ModelTrack>;
  /** Evaluate the start rule using headless compile and seek semantics. */
  sample(options?: SampleOptions): CompileGeometryResult;
  sampleAsync(options?: SampleOptions): Promise<CompileGeometryResult>;
  /** Prepare an independent WebGL2 or injected view, paused at zero. */
  attach(options: AttachOptions): ModelResult<AttachedView>;
  /** Select a built-in renderer using createModelerAsync options. */
  attachAsync(options: AsyncAttachOptions): Promise<ModelResult<AsyncAttachedView>>;
  /** Close all views first. Disposing invalidates borrowed handles. */
  dispose(): void;
}

export interface ModelSurface extends SurfaceIndex {
  /** Return a detached copy in definition coordinates. */
  getGeometry(): GeometryBuffers;
}
/** Detached pose with unit XYZW orientation. */
export interface TrackFrame {
  readonly position: Vec3;
  readonly orientation: Quat;
  readonly scale: number;
  readonly color: readonly [number, number, number, number];
  readonly weight: readonly [number, number, number, number];
}
export interface ModelTrack {
  /** Full ordered polyline, including a resampled closing key. */
  keys(): readonly TrackFrame[];
  /** Sample on the track clock and solve live connections at this time. */
  sampleTime(seconds: number): TrackFrame | null;
  /** Earlier segments win distance ties. Empty tracks return null. */
  closestPoint(center: Vec3): TrackFrame | null;
  /** First sphere intersection in traversal order, or null on a miss. */
  firstIntersection(center: Vec3, radius: number): TrackFrame | null;
}
