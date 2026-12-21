import type { Scheduler } from '../animation/index.js';
import type { CameraView } from '../camera/types.js';
import type { FontResources } from '../fonts/types.js';
import type { GeometryBuffers } from '../geometry/index.js';
import type { ModuleResolver } from '../language/index.js';
import type { MeshResources } from '../meshes/index.js';
import type { RenderBackend, ShaderSources } from '../render/index.js';

export type { Scheduler } from '../animation/index.js';
export type { Timeline } from '../animation/index.js';
export type { CameraView } from '../camera/types.js';
export type { ModuleResolver } from '../language/index.js';
export type { ShaderSources } from '../render/index.js';

export type ParamValue = number | boolean | string;
export type Params = Readonly<Record<string, ParamValue>>;

export type AsyncModelerOptions = Omit<
  ModelerOptions,
  'element' | 'backend' | 'shaders' | 'materialPreview'
> & {
  readonly element: HTMLCanvasElement;
  readonly backend?: 'auto' | 'webgpu' | 'webgl2';
};
export type AsyncModelerView = ModelerView & { readonly technology: 'webgpu' | 'webgl2' };

export interface ModelerOptions {
  /** Named top-first sRGB RGBA8 images for a library-created raster backend. */
  readonly images?: import('../render/texture-images.js').TextureImages;
  /** Linear RGB panorama for built-in raster lighting and background. */
  readonly environmentMap?: import('../environment/index.js').EnvironmentMap;
  readonly materialPreview?: boolean;
  readonly meshes?: MeshResources;
  readonly element?: HTMLElement;
  readonly fonts?: FontResources;
  readonly params?: Params;
  readonly shaders?: ShaderSources;
  readonly backend?: RenderBackend;
  readonly resolver?: ModuleResolver;
  readonly scheduler?: Scheduler;
}

export interface ParamMetadata {
  readonly name: string;
  readonly type: 'int' | 'float' | 'bool' | 'enum';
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
  'params' | 'resolver' | 'fonts' | 'meshes'
> & { readonly time?: number };
export type CompileGeometryResult =
  | { readonly ok: true; readonly geometry: GeometryBuffers; readonly diagnostics: [] }
  | { readonly ok: false; readonly geometry: null; readonly diagnostics: Diagnostic[] };

export interface ModelerView {
  compile(source: string): CompileResult;
  play(): void;
  pause(): void;
  seek(t: number): void;
  onProgress(cb: (current: number, total: number) => void): () => void;
  getParams(): readonly ParamMetadata[];
  getPresets(): Readonly<Record<string, Params>>;
  getParamValues(): Params;
  setParams(params: Params): void;
  getCamera(): CameraView;
  orbit(dx: number, dy: number): void;
  /** Pan by fractional viewport extents, positive right/down. */
  pan(dx: number, dy: number): void;
  zoom(delta: number): void;
  resetCamera(): void;
  resize(width: number, height: number, dpr?: number): void;
  /** Detached world-space triangles at the current pose. */
  getGeometry(): GeometryBuffers;
  /** Static binary glTF 2.0 at the current pose. */
  exportGLB(): Uint8Array;
  exportSTL(): Uint8Array;
  exportPNG(width: number, height: number): Promise<Blob>;
  dispose(): void;
}
