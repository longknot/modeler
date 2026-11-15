import {
  type CameraView,
  cameraFrame,
  copyCamera,
  createDefaultCamera,
  orbitCamera,
  zoomCamera,
} from '../camera/index.js';
import { evaluate } from '../evaluator/index.js';
import { exportPNG as encodePng, exportSTL as encodeStl } from '../export/index.js';
import { buildGeometry } from '../geometry/index.js';
import type { GeometryBuffers } from '../geometry/index.js';
import type { SceneDef } from '../ir/index.js';
import {
  type ModuleResolver,
  type ParamDef,
  type PresetDef,
  lowerProgram,
  parse,
} from '../language/index.js';
import { createWebGL2Backend } from '../render/index.js';
import type { RenderBackend, RenderFrame } from '../render/index.js';
import { ModelerError } from './errors.js';
import { createMulberry32 } from './rng.js';
import type {
  CompileResult,
  Diagnostic,
  ModelerOptions,
  ModelerView,
  ParamMetadata,
  Params,
} from './types.js';

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] as const;

const BACKEND_METHODS = [
  'resize',
  'upload',
  'render',
  'isAvailable',
  'capturePixels',
  'dispose',
] as const;

interface CompiledState {
  readonly scene: SceneDef;
  readonly buffers: GeometryBuffers;
  readonly params: readonly ParamDef[];
  readonly presets: readonly PresetDef[];
}

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function failure(code: string, message: string): never {
  throw new ModelerError(code, message);
}

function validateParams(value: unknown): Params {
  if (!isPlainObject(value)) {
    failure('API-E004', 'Params must be a plain object');
  }
  const copy = Object.create(null) as Record<string, number | boolean | string>;
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string' || typeof entry === 'boolean') {
      copy[key] = entry;
    } else if (typeof entry === 'number' && Number.isFinite(entry)) {
      copy[key] = entry;
    } else {
      failure('API-E004', `Param "${key}" must be a string, boolean, or finite number`);
    }
  }
  return copy;
}

function validateResolver(value: unknown): asserts value is ModuleResolver {
  if (typeof value !== 'object' || value === null) {
    failure('API-E004', 'ModuleResolver must be an object');
  }
  if (typeof (value as { readonly resolve?: unknown }).resolve !== 'function') {
    failure('API-E004', 'ModuleResolver.resolve must be a function');
  }
}

function validateBackend(value: unknown): asserts value is RenderBackend {
  if ((typeof value !== 'object' && typeof value !== 'function') || value === null) {
    failure('API-E004', 'RenderBackend must be an object or function');
  }
  const record = value as Record<string, unknown>;
  for (const method of BACKEND_METHODS) {
    if (typeof record[method] !== 'function') {
      failure('API-E004', `RenderBackend.${method} must be a function`);
    }
  }
}

function resolveCanvas(element: unknown): HTMLCanvasElement {
  if (typeof element !== 'object' || element === null) {
    failure('API-E002', 'ModelerOptions.element is required without an injected backend');
  }
  const canvas = element as Partial<HTMLCanvasElement>;
  if (
    typeof canvas.getContext !== 'function' ||
    typeof canvas.addEventListener !== 'function' ||
    typeof canvas.removeEventListener !== 'function' ||
    typeof canvas.width !== 'number' ||
    typeof canvas.height !== 'number'
  ) {
    failure('API-E002', 'ModelerOptions.element must provide the canvas contract');
  }
  return canvas as HTMLCanvasElement;
}

function toDiagnostics(
  values: readonly { readonly code: string; readonly message: string }[],
): Diagnostic[] {
  return values.map(({ code, message }) => ({ code, message }));
}

class ModelerViewImpl implements ModelerView {
  private readonly backend: RenderBackend;
  private readonly resolver: ModuleResolver | undefined;
  private readonly hostCanvas: HTMLCanvasElement | null;
  private readonly rng = createMulberry32();
  private camera: CameraView = createDefaultCamera();
  private injectedAspect = 1;
  private params: Params;
  private compiled: CompiledState | null = null;
  private disposed = false;

  constructor(
    backend: RenderBackend,
    params: Params,
    resolver: ModuleResolver | undefined,
    hostCanvas: HTMLCanvasElement | null,
  ) {
    this.backend = backend;
    this.params = params;
    this.resolver = resolver;
    this.hostCanvas = hostCanvas;
  }

  compile(source: string): CompileResult {
    this.assertActive();
    if (typeof source !== 'string') {
      failure('API-E004', 'compile source must be a string');
    }

    const parsed = parse(source);
    if (!parsed.ok) {
      this.clearCompiled();
      return { ok: false, diagnostics: toDiagnostics(parsed.diagnostics) };
    }

    const lowered = lowerProgram(parsed.ast, source, {
      params: this.params,
      ...(this.resolver === undefined ? {} : { resolver: this.resolver }),
    });
    if (!lowered.ok) {
      this.clearCompiled();
      return { ok: false, diagnostics: toDiagnostics(lowered.diagnostics) };
    }

    const evaluated = evaluate(lowered.document.scene, {
      params: this.params,
      seed: 0,
      t: 0,
      rng: this.rng,
    });
    if (!evaluated.ok) {
      this.clearCompiled();
      return { ok: false, diagnostics: toDiagnostics(evaluated.diagnostics) };
    }

    const geometry = buildGeometry(evaluated.stream, {
      isosurfaces: lowered.document.scene.settings.isosurfaces,
    });
    if (!geometry.ok) {
      this.clearCompiled();
      return { ok: false, diagnostics: toDiagnostics(geometry.diagnostics) };
    }

    this.compiled = {
      scene: lowered.document.scene,
      buffers: geometry.buffers,
      params: lowered.params,
      presets: lowered.presets,
    };
    if (this.backend.isAvailable()) {
      this.backend.upload(geometry.buffers);
      this.backend.render(this.frame());
    }
    return { ok: true, diagnostics: [] };
  }

  play(): void {
    this.assertActive();
    this.deferred('play');
  }

  pause(): void {
    this.assertActive();
    this.deferred('pause');
  }

  seek(_t: number): void {
    this.assertActive();
    this.deferred('seek');
  }

  onProgress(_cb: (current: number, total: number) => void): () => void {
    this.assertActive();
    this.deferred('onProgress');
  }

  getParams(): readonly ParamMetadata[] {
    this.assertActive();
    const params = this.compiled?.params ?? [];
    return params.map((param) => ({
      name: param.name,
      type: param.type,
      defaultValue: param.defaultValue,
      min: param.min,
      max: param.max,
      items: param.items === null ? null : [...param.items],
    }));
  }

  getPresets(): Readonly<Record<string, Params>> {
    this.assertActive();
    const presets = this.compiled?.presets ?? [];
    const result = Object.create(null) as Record<string, Params>;
    for (const preset of presets) {
      result[preset.name] = Object.assign(Object.create(null) as Params, preset.values);
    }
    return result;
  }

  getParamValues(): Params {
    this.assertActive();
    return Object.assign(Object.create(null) as Params, this.params);
  }

  setParams(params: Params): void {
    this.assertActive();
    this.params = validateParams(params);
  }

  getCamera(): CameraView {
    this.assertActive();
    return copyCamera(this.camera);
  }

  orbit(dx: number, dy: number): void {
    this.assertActive();
    this.camera = orbitCamera(this.camera, dx, dy);
    this.renderCamera();
  }

  zoom(delta: number): void {
    this.assertActive();
    this.camera = zoomCamera(this.camera, delta);
    this.renderCamera();
  }

  resetCamera(): void {
    this.assertActive();
    this.camera = createDefaultCamera();
    this.renderCamera();
  }

  resize(width: number, height: number, dpr = 1): void {
    this.assertActive();
    if (!isPositiveFinite(width) || !isPositiveFinite(height) || !isPositiveFinite(dpr)) return;
    if (this.hostCanvas === null) this.injectedAspect = width / height;
    this.backend.resize(width, height, dpr);
    this.renderCamera();
  }

  exportSTL(): Uint8Array {
    this.assertActive();
    const compiled = this.compiled;
    if (compiled === null) {
      failure('API-E004', 'No compiled scene is available for export');
    }
    return encodeStl(compiled.buffers);
  }

  exportPNG(width: number, height: number): Promise<Blob> {
    this.assertActive();
    const compiled = this.compiled;
    if (compiled === null || !this.backend.isAvailable()) {
      failure('API-E004', 'No compiled scene or renderer is available for export');
    }
    this.backend.upload(compiled.buffers);
    const aspect = isPositiveFinite(width) && isPositiveFinite(height) ? width / height : 1;
    this.backend.render(this.frame(aspect));
    const result = encodePng(this.backend, width, height);
    return result.finally(() => {
      if (this.disposed) return;
      try {
        this.renderCamera();
      } catch {
        return;
      }
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.compiled = null;
    try {
      this.backend.dispose();
    } catch {
      return;
    }
  }

  private aspect(): number {
    if (this.hostCanvas !== null) {
      const { width, height } = this.hostCanvas;
      return isPositiveFinite(width) && isPositiveFinite(height) ? width / height : 1;
    }
    return this.injectedAspect;
  }

  private frame(aspect = this.aspect()): RenderFrame {
    const camera = cameraFrame(this.camera, aspect);
    return {
      viewProjection: camera.viewProjection,
      cameraPosition: camera.cameraPosition,
      bones: [Float32Array.from(IDENTITY)],
    };
  }

  private renderCamera(): void {
    if (this.compiled === null || !this.backend.isAvailable()) return;
    this.backend.render(this.frame());
  }

  private assertActive(): void {
    if (this.disposed) {
      failure('API-E001', 'View has been disposed');
    }
  }

  private clearCompiled(): void {
    this.compiled = null;
  }

  private deferred(method: string): never {
    failure('API-E003', `${method} is unavailable until animation is implemented`);
  }
}

export function createModeler(options: ModelerOptions): ModelerView {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    failure('API-E004', 'ModelerOptions must be an object');
  }
  const input = options;

  const params = input.params === undefined ? {} : validateParams(input.params);
  if (input.resolver !== undefined) validateResolver(input.resolver);
  const resolver = input.resolver;

  let backend: RenderBackend;
  let hostCanvas: HTMLCanvasElement | null = null;
  if (input.backend !== undefined) {
    validateBackend(input.backend);
    backend = input.backend;
  } else {
    const canvas = resolveCanvas(input.element);
    hostCanvas = canvas;
    try {
      backend = createWebGL2Backend(
        canvas,
        input.shaders === undefined ? {} : { shaders: input.shaders },
      );
    } catch (error) {
      const cause = error as { readonly code?: unknown; readonly message?: unknown };
      const code = typeof cause.code === 'string' ? cause.code : 'unknown';
      const detail = typeof cause.message === 'string' ? cause.message : String(error);
      failure('API-E005', `Unable to create the WebGL2 backend (${code}): ${detail}`);
    }
  }

  return new ModelerViewImpl(backend, params, resolver, hostCanvas);
}
