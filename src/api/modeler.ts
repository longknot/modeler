import { bakePose } from '../animation/bake.js';
import { type Scheduler, type Timeline, createTimeline } from '../animation/index.js';
import { type AnimationPlan, createAnimationPlan } from '../animation/plan.js';
import { IDENTITY_MATRIX } from '../animation/program.js';
import {
  type CameraView,
  cameraFrame,
  copyCamera,
  createDefaultCamera,
  orbitCamera,
  panCamera,
  sceneCameraFrame,
  zoomCamera,
} from '../camera/index.js';
import { evaluate, evaluateForAnimation } from '../evaluator/index.js';
import { exportPNG as encodePng, exportSTL as encodeStl } from '../export/index.js';
import { buildGeometry } from '../geometry/index.js';
import type { GeometryBuffers } from '../geometry/index.js';
import type { CameraPose, CommandStream, SceneDef } from '../ir/index.js';
import {
  type ModuleResolver,
  type ParamDef,
  type PresetDef,
  lowerProgram,
  parse,
} from '../language/index.js';
import { MeshError, type MeshResources, snapshotMeshResources } from '../meshes/index.js';
import { boneCapacity } from '../render/bones.js';
import { createWebGL2Backend } from '../render/index.js';
import type { RenderBackend, RenderFrame, RenderLight } from '../render/index.js';
import { assertMaterialSupport } from '../render/validation.js';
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

import type { FontResources } from '../fonts/types.js';

const BACKEND_METHODS = [
  'resize',
  'upload',
  'render',
  'isAvailable',
  'capturePixels',
  'dispose',
] as const;

interface CompiledState {
  readonly meshes: MeshResources;
  readonly fonts: FontResources;
  readonly plan: AnimationPlan | null;
  readonly bones: readonly Float32Array[];
  readonly scene: SceneDef;
  readonly buffers: GeometryBuffers;
  readonly geometryKey: string;
  readonly lights: readonly RenderLight[];
  readonly camera: CameraPose | null;
  readonly params: readonly ParamDef[];
  readonly presets: readonly PresetDef[];
}

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function geometryInputKey(stream: CommandStream): string {
  const { camera: _camera, lights: _lights, ...geometry } = stream;
  // Include every geometry field, including named profiles. JSON normally loses
  // signed zero, so preserve it in numeric slots with a non-numeric marker.
  return JSON.stringify(geometry, (_key, value: unknown) =>
    typeof value === 'number' && Object.is(value, -0) ? { negativeZero: true } : value,
  );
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
  private readonly scheduler: Scheduler;
  private readonly progressCallbacks = new Set<(current: number, total: number) => void>();
  private camera: CameraView = createDefaultCamera();
  private injectedAspect = 1;
  private params: Params;
  private compiled: CompiledState | null = null;
  private uploadedBuffers: GeometryBuffers | null = null;
  private timeline: Timeline | null = null;
  private disposed = false;

  constructor(
    backend: RenderBackend,
    params: Params,
    resolver: ModuleResolver | undefined,
    hostCanvas: HTMLCanvasElement | null,
    scheduler: Scheduler,
    private readonly fonts: FontResources,
    private readonly meshes: MeshResources,
  ) {
    this.backend = backend;
    this.params = params;
    this.resolver = resolver;
    this.hostCanvas = hostCanvas;
    this.scheduler = scheduler;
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

    let meshes: MeshResources;
    try {
      meshes = snapshotMeshResources(this.meshes);
    } catch (error) {
      this.clearCompiled();
      return {
        ok: false,
        diagnostics: [
          {
            code: error instanceof MeshError ? error.code : 'MSH-E002',
            message: error instanceof Error ? error.message : 'Invalid meshes',
          },
        ],
      };
    }
    const fonts = { ...this.fonts };
    const recorded = evaluateForAnimation(lowered.document.scene, {
      params: this.params,
      seed: 0,
      t: 0,
      rng: this.rng,
      fonts,
    });
    const evaluated = recorded.result;
    if (!evaluated.ok) {
      this.clearCompiled();
      return { ok: false, diagnostics: toDiagnostics(evaluated.diagnostics) };
    }

    let maxBones: number;
    try {
      maxBones = boneCapacity(this.backend.getCapabilities?.());
    } catch (error) {
      this.clearCompiled();
      failure('API-E004', error instanceof Error ? error.message : 'Invalid backend capacity');
    }
    const planned = createAnimationPlan(
      lowered.document.scene,
      evaluated.stream,
      recorded.recording,
      maxBones,
    );
    const plan = planned?.plan ?? null;
    const geometry = buildGeometry(planned?.stream ?? evaluated.stream, {
      isosurfaces: lowered.document.scene.settings.isosurfaces,
      meshes,
    });
    if (!geometry.ok) {
      this.clearCompiled();
      return { ok: false, diagnostics: toDiagnostics(geometry.diagnostics) };
    }

    this.stopTimeline();
    this.uploadedBuffers = null;
    this.compiled = {
      meshes,
      fonts,
      plan,
      bones: plan?.sample(0).bones ?? [new Float32Array(IDENTITY_MATRIX)],
      scene: lowered.document.scene,
      buffers: geometry.buffers,
      geometryKey: plan === null ? geometryInputKey(evaluated.stream) : '',
      lights: evaluated.stream.lights ?? [],
      camera: evaluated.stream.camera ?? null,
      params: lowered.params,
      presets: lowered.presets,
    };
    this.timeline = this.createTimelineFor(lowered.document.scene);
    if (this.backend.isAvailable()) {
      this.ensureUploaded();
      this.backend.render(this.frame());
    }
    return { ok: true, diagnostics: [] };
  }

  play(): void {
    this.assertActive();
    if (this.compiled === null || this.timeline === null) {
      failure('API-E004', 'No compiled scene with a positive duration is available');
    }
    this.timeline.play();
  }

  pause(): void {
    this.assertActive();
    this.timeline?.pause();
  }

  seek(t: number): void {
    this.assertActive();
    if (typeof t !== 'number' || !Number.isFinite(t)) {
      failure('API-E004', 'seek time must be a finite number');
    }
    if (this.compiled === null) return;
    if (this.timeline !== null) {
      this.timeline.seek(t);
      return;
    }
    const next = Math.max(0, t);
    this.evaluateAt(next);
    this.emitProgress(next, this.compiled.scene.settings.duration ?? 0);
  }

  onProgress(cb: (current: number, total: number) => void): () => void {
    this.assertActive();
    if (typeof cb !== 'function') {
      failure('API-E004', 'onProgress callback must be a function');
    }
    this.progressCallbacks.add(cb);
    return () => {
      this.progressCallbacks.delete(cb);
    };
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

  pan(dx: number, dy: number): void {
    this.assertActive();
    this.camera = panCamera(this.camera, this.compiled?.camera ?? null, dx, dy, this.aspect());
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
    return encodeStl(
      compiled.plan?.kind === 'bones'
        ? bakePose(compiled.buffers, compiled.bones)
        : compiled.buffers,
    );
  }

  exportPNG(width: number, height: number): Promise<Blob> {
    this.assertActive();
    const compiled = this.compiled;
    if (compiled === null || !this.backend.isAvailable()) {
      failure('API-E004', 'No compiled scene or renderer is available for export');
    }
    this.ensureUploaded(compiled.plan === null);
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
    this.stopTimeline();
    this.progressCallbacks.clear();
    this.compiled = null;
    this.uploadedBuffers = null;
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
    const sceneCamera = this.compiled?.camera ?? null;
    const camera =
      sceneCamera === null
        ? cameraFrame(this.camera, aspect)
        : sceneCameraFrame(sceneCamera, this.camera, aspect);
    return {
      viewProjection: camera.viewProjection,
      cameraPosition: camera.cameraPosition,
      bones: this.compiled?.bones ?? [new Float32Array(IDENTITY_MATRIX)],
      ...(this.compiled !== null && this.compiled.lights.length > 0
        ? { lights: this.compiled.lights }
        : {}),
    };
  }

  private renderCamera(): void {
    if (this.compiled === null || !this.backend.isAvailable()) return;
    this.ensureUploaded();
    this.backend.render(this.frame());
  }

  private ensureUploaded(force = false): void {
    const buffers = this.compiled?.buffers;
    if (buffers === undefined) return;
    if (force || buffers !== this.uploadedBuffers) {
      assertMaterialSupport(buffers, this.backend.getCapabilities?.());
      this.backend.upload(buffers);
      this.uploadedBuffers = buffers;
    }
  }

  private assertActive(): void {
    if (this.disposed) {
      failure('API-E001', 'View has been disposed');
    }
  }

  private createTimelineFor(scene: SceneDef): Timeline | null {
    const duration = scene.settings.duration;
    if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) {
      return null;
    }
    try {
      return createTimeline({
        scheduler: this.scheduler,
        duration,
        onTick: (t) => this.evaluateAt(t),
        onProgress: (current, total) => this.emitProgress(current, total),
      });
    } catch (error) {
      const code = error as { readonly code?: unknown; readonly message?: unknown };
      const detail = typeof code.message === 'string' ? code.message : String(error);
      failure('API-E004', detail);
    }
  }

  private evaluateAt(t: number): void {
    const compiled = this.compiled;
    if (compiled === null) return;
    if (compiled.plan !== null) {
      try {
        this.compiled = { ...compiled, ...compiled.plan.sample(t) };
      } catch (error) {
        failure('API-E004', error instanceof Error ? error.message : 'Animation sampling failed');
      }
      this.renderCamera();
      return;
    }
    const fonts = compiled.fonts;
    const evaluated = evaluate(compiled.scene, {
      params: this.params,
      seed: 0,
      t,
      rng: this.rng,
      fonts,
    });
    if (!evaluated.ok) {
      const diagnostic = evaluated.diagnostics[0];
      failure('API-E004', diagnostic?.message ?? 'Evaluation failed');
    }
    const geometryKey = geometryInputKey(evaluated.stream);
    let buffers = compiled.buffers;
    if (geometryKey !== compiled.geometryKey) {
      const geometry = buildGeometry(evaluated.stream, {
        isosurfaces: compiled.scene.settings.isosurfaces,
        meshes: compiled.meshes,
      });
      if (!geometry.ok) {
        const diagnostic = geometry.diagnostics[0];
        failure('API-E004', diagnostic?.message ?? 'Geometry build failed');
      }
      buffers = geometry.buffers;
    }
    this.compiled = {
      ...compiled,
      buffers,
      geometryKey,
      lights: evaluated.stream.lights ?? [],
      camera: evaluated.stream.camera ?? null,
    };
    if (this.backend.isAvailable()) {
      this.ensureUploaded(true);
      this.backend.render(this.frame());
    }
  }

  private emitProgress(current: number, total: number): void {
    for (const cb of [...this.progressCallbacks]) {
      try {
        cb(current, total);
      } catch {}
    }
  }

  private stopTimeline(): void {
    this.timeline?.pause();
    this.timeline = null;
  }

  private clearCompiled(): void {
    this.stopTimeline();
    this.compiled = null;
    this.uploadedBuffers = null;
  }
}

function createDefaultScheduler(): Scheduler {
  const now = (): number => {
    const performance = globalThis.performance;
    return typeof performance?.now === 'function' ? performance.now() : Date.now();
  };
  const raf = (
    globalThis as {
      requestAnimationFrame?: (callback: (timestamp: number) => void) => number;
    }
  ).requestAnimationFrame;
  const caf = (globalThis as { cancelAnimationFrame?: (handle: number) => void })
    .cancelAnimationFrame;
  if (typeof raf === 'function' && typeof caf === 'function') {
    return {
      now,
      request: (callback) => raf(callback),
      cancel: (handle) => caf(handle),
    };
  }
  return {
    now,
    request: (callback) => setTimeout(() => callback(now()), 16) as unknown as number,
    cancel: (handle) => clearTimeout(handle),
  };
}

function validateScheduler(value: unknown): asserts value is Scheduler {
  if (typeof value !== 'object' || value === null) {
    failure('API-E004', 'Scheduler must be an object');
  }
  const scheduler = value as { now?: unknown; request?: unknown; cancel?: unknown };
  if (
    typeof scheduler.now !== 'function' ||
    typeof scheduler.request !== 'function' ||
    typeof scheduler.cancel !== 'function'
  ) {
    failure('API-E004', 'Scheduler must implement now(), request(), and cancel()');
  }
}

export function createModeler(options: ModelerOptions): ModelerView {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    failure('API-E004', 'ModelerOptions must be an object');
  }
  const input = options;

  const params = input.params === undefined ? {} : validateParams(input.params);
  if (input.resolver !== undefined) validateResolver(input.resolver);
  if (input.scheduler !== undefined) validateScheduler(input.scheduler);
  const resolver = input.resolver;
  const scheduler = input.scheduler ?? createDefaultScheduler();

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

  return new ModelerViewImpl(
    backend,
    params,
    resolver,
    hostCanvas,
    scheduler,
    input.fonts ?? {},
    input.meshes ?? {},
  );
}
