import type { CameraView } from '../camera/types.js';
import type { ModuleResolver } from '../language/index.js';
import type { RenderBackend, ShaderSources } from '../render/index.js';

export type { CameraView } from '../camera/types.js';
export type { ModuleResolver } from '../language/index.js';
export type { ShaderSources } from '../render/index.js';

export type ParamValue = number | boolean | string;
export type Params = Readonly<Record<string, ParamValue>>;

export interface ModelerOptions {
  readonly element?: HTMLElement;
  readonly params?: Params;
  readonly shaders?: ShaderSources;
  readonly backend?: RenderBackend;
  readonly resolver?: ModuleResolver;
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
  zoom(delta: number): void;
  resetCamera(): void;
  resize(width: number, height: number, dpr?: number): void;
  exportSTL(): Uint8Array;
  exportPNG(width: number, height: number): Promise<Blob>;
  dispose(): void;
}
