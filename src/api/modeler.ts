import { bakePose, snapshotPose } from '../animation/bake.js';
import { type Scheduler, type Timeline, createTimeline } from '../animation/index.js';
import type { AnimationPlan } from '../animation/plan.js';
import { IDENTITY_MATRIX, poseMatrix } from '../animation/program.js';
import { compileAnimationGeometry, whollyDynamic } from '../animation/strict.js';
import {
  type CameraView,
  DEFAULT_FOV,
  cameraFrame,
  composeCameraPose,
  copyCamera,
  createDefaultCamera,
  orbitCamera,
  panCamera,
  sceneCameraFrame,
  worldCameraFrame,
  zoomCamera,
} from '../camera/index.js';
import type { Vec3 } from '../camera/types.js';
import { EvalFailure } from '../evaluator/errors.js';
import { evaluateForAnimation } from '../evaluator/index.js';
import {
  type ProjectionCapture,
  ProjectionTargets,
  type SurfaceCache,
} from '../evaluator/projection.js';
import type { NamedFrame } from '../evaluator/recording.js';
import { exportPNG as encodePng, exportSTL as encodeStl, exportGLB } from '../export/index.js';
import { BONE_CAP } from '../geometry/constants.js';
import { HeightError, type HeightMaps, snapshotHeightMaps } from '../geometry/height-map.js';
import { buildGeometry, joinGeometry } from '../geometry/index.js';
import type { GeometryBuffers } from '../geometry/index.js';
import type { ManifoldLoader, SolidKernel } from '../geometry/solids/kernel.js';
import { initialize, initialized } from '../geometry/solids/manifold.js';
import type { CommandStream, CameraPose as SceneCameraPose, SceneDef } from '../ir/index.js';
import type { RuleIterator } from '../ir/types.js';
import {
  type ModuleResolver,
  type ParamDef,
  type PresetDef,
  bindParams,
  parse,
} from '../language/index.js';
import { type LowerResult, lowerWithBindings } from '../language/lower.js';
import { normalizeQuat, readQuaternion } from '../math/quaternions.js';
import { MeshError, type MeshResources, snapshotMeshResources } from '../meshes/index.js';
import { boneCapacity } from '../render/bones.js';
import { createWebGL2Backend } from '../render/index.js';
import type { RenderBackend, RenderFrame, RenderLight } from '../render/index.js';
import { assertMaterialSupport } from '../render/validation.js';
import { tryWebGPUBackend, validateWebGPUOptions } from '../render/webgpu.js';
import { readCamera } from './camera.js';
import { ModelerError } from './errors.js';
import { type Lens, Projection, defaultLens, hitPlane, patchLens } from './projection.js';
import { createMulberry32 } from './rng.js';
import type { Anchor } from './types.js';
import type { ShaderUniforms, WorldPlane } from './types.js';
import type {
  AsyncModelerOptions,
  AsyncModelerView,
  CameraInput,
  CameraPose,
  CompileGeometryOptions,
  CompileGeometryResult,
  CompileResult,
  Diagnostic,
  LiveValue,
  ModelerOptions,
  ModelerView,
  ParamMetadata,
  ParamValue,
  Params,
  ProjectionOptions,
} from './types.js';
import { Uniforms } from './uniforms.js';

import type { FontResources } from '../fonts/types.js';

const BACKEND_METHODS = [
  'resize',
  'upload',
  'render',
  'isAvailable',
  'capturePixels',
  'dispose',
] as const;

function snapshotAnchor({ name, index, frame }: NamedFrame): Anchor {
  return {
    name,
    index,
    position: [...frame.position],
    rotation: [...frame.orientation],
    scale: frame.scale,
    matrix: poseMatrix(frame),
  };
}

interface CompiledState {
  readonly projections?: ProjectionTargets;
  readonly anchors: readonly NamedFrame[];
  readonly liveValues: ReadonlyMap<string, LiveValue>;
  readonly time: number;
  readonly meshes: MeshResources;
  readonly heightMaps?: HeightMaps;
  readonly fonts: FontResources;
  readonly plan: AnimationPlan | null;
  readonly parts?: readonly GeometryBuffers[];
  readonly bones: readonly Float32Array[];
  readonly scene: SceneDef;
  readonly buffers: GeometryBuffers;
  readonly geometryKey: string;
  readonly lights: readonly RenderLight[];
  readonly camera: SceneCameraPose | null;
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

function copyParam(value: ParamValue): ParamValue {
  return typeof value === 'object' ? [...value] : value;
}

function validateParams(value: unknown): Params {
  if (!isPlainObject(value)) {
    failure('API-E004', 'Params must be a plain object');
  }
  const copy = Object.create(null) as Record<string, ParamValue>;
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string' || typeof entry === 'boolean') {
      copy[key] = entry;
    } else if (typeof entry === 'number' && Number.isFinite(entry)) {
      copy[key] = entry;
    } else {
      const rotation = readQuaternion(entry);
      if (!rotation)
        failure(
          'API-E004',
          `Param "${key}" must be a string, boolean, finite number or XYZW quaternion`,
        );
      copy[key] = rotation;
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

function kernelFailure(code: string, message: string): CompileResult {
  return { ok: false, diagnostics: [{ code, message }] };
}
export interface BoundProgram {
  readonly ok: true;
  readonly params: Params;
  readonly lowered: Extract<LowerResult, { ok: true }>;
  readonly fonts: FontResources;
  readonly geometryOptions: import('../geometry/index.js').GeometryOptions & {
    readonly meshes: MeshResources;
  };
}

export function bindProgram(
  source: string,
  params: Params,
  resolver: ModuleResolver | undefined,
  resources: { fonts: FontResources; meshes: MeshResources; heightMaps: HeightMaps | undefined },
  loader: ManifoldLoader | undefined,
  tracks?: Map<string, RuleIterator>,
): BoundProgram | Extract<CompileResult, { ok: false }> {
  if (typeof source !== 'string') {
    failure('API-E004', 'compile source must be a string');
  }

  const parsed = parse(source);
  if (!parsed.ok) {
    return { ok: false, diagnostics: toDiagnostics(parsed.diagnostics) };
  }

  const lowered = lowerWithBindings(
    parsed.ast,
    source,
    {
      params,
      ...(resolver === undefined ? {} : { resolver }),
    },
    tracks,
  );
  if (!lowered.ok) {
    return { ok: false, diagnostics: toDiagnostics(lowered.diagnostics) };
  }

  let meshes: MeshResources;
  let heightMaps: HeightMaps | undefined;
  try {
    meshes = snapshotMeshResources(resources.meshes);
    if (resources.heightMaps !== undefined) heightMaps = snapshotHeightMaps(resources.heightMaps);
  } catch (error) {
    return {
      ok: false,
      diagnostics: [
        {
          code:
            error instanceof MeshError || error instanceof HeightError ? error.code : 'MSH-E002',
          message: error instanceof Error ? error.message : 'Invalid meshes',
        },
      ],
    };
  }
  const fonts = { ...resources.fonts };
  const geometryOptions = {
    ...(loader && { loadManifold: loader }),
    isosurfaces: lowered.document.scene.settings.isosurfaces,
    meshes,
    ...(heightMaps && { heightMaps }),
  };
  return { ok: true, params, lowered, geometryOptions, fonts };
}

type Preparation =
  | CompileResult
  | { loader: ManifoldLoader; revision: number; finish: () => CompileResult };

export function finishSync(stage: Preparation): CompileResult {
  return 'finish' in stage
    ? kernelFailure('API-E008', 'Manifold is cold. Use compileAsync or compileGeometryAsync.')
    : stage;
}

export class ModelerViewImpl implements ModelerView {
  private revision = 0;
  private readonly solidOptions: { loadManifold?: ManifoldLoader };
  readonly solidKernel: SolidKernel;
  private readonly backend: RenderBackend | null;
  private readonly resolver: ModuleResolver | undefined;
  private readonly hostCanvas: HTMLCanvasElement | null;
  private readonly rng = createMulberry32();
  private readonly scheduler: Scheduler;
  private readonly progressCallbacks = new Set<(current: number, total: number) => void>();
  private lens: Lens = defaultLens;
  private cameraOverride: CameraPose | null = null;
  private camera: CameraView = createDefaultCamera();
  private viewport: readonly [number, number] = [1, 1];
  private params: Params;
  private compiled: CompiledState | null = null;
  private uploadedParts: readonly GeometryBuffers[] | null = null;
  private uploadedBuffers: GeometryBuffers | null = null;
  private timeline: Timeline | null = null;
  private disposed = false;
  private updateDepth = 0;
  private redrawPending = false;
  private posePending = false;

  constructor(
    backend: RenderBackend | null,
    params: Params,
    resolver: ModuleResolver | undefined,
    hostCanvas: HTMLCanvasElement | null,
    scheduler: Scheduler,
    private readonly fonts: FontResources,
    private readonly meshes: MeshResources,
    private readonly heightMaps: HeightMaps | undefined,
    loader: ManifoldLoader | undefined,
    private readonly uniforms = new Uniforms(),
    readonly capture?: ProjectionCapture,
  ) {
    this.solidKernel = loader ? 'manifold' : 'native';
    this.solidOptions = loader ? { loadManifold: loader } : {};
    this.backend = backend;
    this.params = params;
    this.resolver = resolver;
    this.hostCanvas = hostCanvas;
    this.scheduler = scheduler;
  }

  compile(source: string): CompileResult {
    return finishSync(this.prepare(source));
  }

  async compileAsync(source: string): Promise<CompileResult> {
    return this.finishAsync(this.prepare(source));
  }

  async finishAsync(stage: Preparation, invalidated?: () => boolean): Promise<CompileResult> {
    if (!('finish' in stage)) return stage;
    const stale = () => this.disposed || stage.revision !== this.revision || invalidated?.();
    const superseded = () => kernelFailure('API-E009', 'Compilation superseded or view disposed');
    try {
      await initialize(stage.loader);
    } catch (error) {
      return stale()
        ? superseded()
        : kernelFailure(
            'API-E008',
            error instanceof Error ? error.message : 'Manifold initialization failed',
          );
    }
    return stale() ? superseded() : stage.finish();
  }

  private prepare(source: string): Preparation {
    this.assertActive();
    const revision = ++this.revision;
    const result = bindProgram(
      source,
      this.params,
      this.resolver,
      {
        fonts: this.fonts,
        meshes: this.meshes,
        heightMaps: this.heightMaps,
      },
      this.solidOptions.loadManifold,
    );
    if (!result.ok) {
      this.clearCompiled();
      return result;
    }
    return this.prepareBound(result, undefined, revision);
  }

  prepareBound(
    program: BoundProgram,
    shared?: SurfaceCache,
    revision = ++this.revision,
  ): Preparation {
    const { lowered, geometryOptions, fonts } = program;
    const { meshes, heightMaps } = geometryOptions;
    const projections = new ProjectionTargets(geometryOptions, this.capture, shared);
    const evaluation = { params: this.params, seed: 0, t: 0, rng: this.rng, fonts, projections };
    const evaluate = () => evaluateForAnimation(lowered.document.scene, evaluation);
    const initial = evaluate();
    // A solid projection target can demand a cold kernel before the outer
    // stream exists. Only that interrupted evaluation needs a replay.
    const interrupted = !initial.result.ok && initial.result.diagnostics[0]?.code === 'API-E008';
    const finish = (): CompileResult => {
      const recorded = interrupted ? evaluate() : initial;
      const evaluated = recorded.result;
      if (!evaluated.ok) {
        this.clearCompiled();
        return { ok: false, diagnostics: toDiagnostics(evaluated.diagnostics) };
      }
      let maxBones: number;
      try {
        maxBones = this.backend ? boneCapacity(this.backend.getCapabilities?.()) : BONE_CAP;
      } catch (error) {
        this.clearCompiled();
        failure('API-E004', error instanceof Error ? error.message : 'Invalid backend capacity');
      }
      let animation: ReturnType<typeof compileAnimationGeometry>;
      try {
        if (
          lowered.params.some((def) => def.live) &&
          (!recorded.recording.eligible ||
            lowered.document.scene.rules.some((rule) => rule.animationMode === 'dynamic'))
        )
          failure('ANIM-E005', 'Live parameters require a fully retained rigid scene');
        animation = compileAnimationGeometry(
          lowered.document.scene,
          evaluated.stream,
          recorded.recording,
          geometryOptions,
          evaluation,
          maxBones,
          !this.backend || typeof this.backend.uploadParts === 'function',
        );
      } catch (error) {
        this.clearCompiled();
        if (error instanceof ModelerError)
          return { ok: false, diagnostics: [{ code: error.code, message: error.message }] };
        throw error;
      }
      const plan = animation.plan;
      const geometry = { buffers: animation.buffers };

      this.stopTimeline();
      this.uploadedBuffers = null;
      this.uploadedParts = null;
      this.lens = defaultLens;
      this.posePending = false;
      this.compiled = {
        liveValues: new Map(),
        ...(plan === null && { projections }),
        time: 0,
        meshes,
        ...(heightMaps && { heightMaps }),
        fonts,
        plan,
        ...(animation.parts ? { parts: animation.parts } : {}),
        bones: plan?.sample(0).bones ?? [new Float32Array(IDENTITY_MATRIX)],
        scene: lowered.document.scene,
        buffers: geometry.buffers,
        geometryKey: plan === null ? geometryInputKey(evaluated.stream) : '',
        anchors: recorded.recording.anchors,
        lights: evaluated.stream.lights ?? [],
        camera: evaluated.stream.camera ?? null,
        params: lowered.params,
        presets: lowered.presets,
      };
      this.timeline = this.createTimelineFor(lowered.document.scene);
      this.renderCamera();
      return { ok: true, diagnostics: [] };
    };
    const loader = this.solidOptions.loadManifold;
    if (
      loader &&
      (interrupted || initial.result.stream?.solidSources?.length) &&
      !initialized(loader)
    )
      return { loader, revision, finish };
    return finish();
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

  beginUpdate(): void {
    this.assertActive();
    this.updateDepth++;
  }

  endUpdate(): void {
    this.assertActive();
    if (this.updateDepth === 0) failure('API-E004', 'endUpdate requires a matching beginUpdate');
    if (this.updateDepth > 1 || !this.redrawPending) {
      this.updateDepth--;
      return;
    }
    try {
      this.resolvePose();
    } finally {
      this.redrawPending = false;
      this.updateDepth = 0;
    }
    this.renderCamera();
  }

  batch<T>(callback: () => T): T {
    this.assertActive();
    if (typeof callback !== 'function') failure('API-E004', 'batch requires a callback');
    this.beginUpdate();
    try {
      return callback();
    } finally {
      if (!this.disposed) this.endUpdate();
    }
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
      ...(param.live && { live: true }),
      type: param.type,
      defaultValue: copyParam(param.defaultValue),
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
    const snapshot = Object.create(null) as Record<string, ParamValue>;
    for (const [name, value] of Object.entries(this.params)) snapshot[name] = copyParam(value);
    return snapshot;
  }

  setParams(params: Params): void {
    this.assertActive();
    this.params = validateParams(params);
    this.revision++;
  }

  setLiveParams(patch: Readonly<Record<string, LiveValue>>): void {
    this.assertActive();
    const compiled = this.compiled;
    if (!compiled) failure('API-E004', 'No compiled scene is available');
    if (!isPlainObject(patch)) failure('API-E004', 'Live parameters require a plain object');
    const entries = Object.entries(patch);
    if (!entries.length) return;
    const values = Object.fromEntries(entries);
    const checked = bindParams(
      compiled.params.filter((def) => def.live),
      values,
    );
    if (!checked.ok) failure('API-E004', checked.diagnostic.message);
    const liveValues = new Map(compiled.liveValues);
    for (const [name] of entries) {
      const value = checked.value.values[name];
      if (typeof value !== 'number' && typeof value !== 'object')
        failure('API-E004', 'Invalid live value');
      liveValues.set(name, value);
      values[name] = value;
    }
    // Live parameters require a fully retained scene. A following seek can
    // sample these edits together with the new time, without an interim pose.
    if (this.updateDepth > 0) {
      this.compiled = { ...compiled, liveValues };
      this.posePending = true;
      this.redrawPending = true;
    } else {
      this.evaluateAt(compiled.time, liveValues);
    }
    this.params = { ...this.params, ...values };
    this.revision++;
  }

  getLiveParams(): Readonly<Record<string, LiveValue>> {
    this.assertActive();
    const compiled = this.compiled;
    if (!compiled) return {};
    return Object.fromEntries(
      compiled.params
        .filter((def) => def.live)
        .map(({ name }) => {
          const value = compiled.liveValues.get(name) ?? compiled.scene.paramValues?.[name];
          return [name, typeof value === 'object' ? [...value] : Number(value)] as const;
        }),
    );
  }

  private effectiveCamera(compiled = this.compiled): CameraView {
    const settings = compiled?.scene.settings;
    const live = settings?.fovParam ? compiled?.liveValues.get(settings.fovParam) : undefined;
    const degrees = this.lens.fov ?? (typeof live === 'number' ? live : settings?.fov);
    return {
      ...this.camera,
      near: this.lens.near,
      far: this.lens.far,
      fov: degrees === undefined ? DEFAULT_FOV : (degrees * Math.PI) / 180,
    };
  }

  setProjection(options: ProjectionOptions): void {
    this.assertActive();
    if (!isPlainObject(options)) failure('API-E004', 'Expected a projection options object');
    const next = patchLens(this.lens, options);
    if (next !== this.lens) this.changeCamera(this.cameraOverride, next);
  }

  setFov(degrees: number): void {
    this.setProjection({ fov: degrees });
  }

  setUniforms(patch: ShaderUniforms): void {
    this.assertActive();
    if (this.uniforms.patch(patch)) this.renderCamera();
  }

  private projection() {
    this.assertActive();
    this.resolvePose();
    if (!this.compiled) failure('API-E004', 'No compiled camera');
    const canvas = this.hostCanvas;
    const [width, height] = canvas
      ? canvas.clientWidth > 0 && canvas.clientHeight > 0
        ? [canvas.clientWidth, canvas.clientHeight]
        : [canvas.width, canvas.height]
      : this.viewport;
    const { viewProjection, cameraPosition } = this.cameraForFrame(this.aspect(), this.compiled);
    return new Projection(viewProjection, cameraPosition, width, height);
  }

  project(point: Vec3) {
    return this.projection().project(point);
  }
  screenRay(x: number, y: number) {
    return this.projection().ray(x, y);
  }
  unprojectToPlane(x: number, y: number, plane: WorldPlane) {
    return hitPlane(this.screenRay(x, y), plane);
  }

  setCamera(input: CameraInput): void {
    this.assertActive();
    this.changeCamera(readCamera(input));
  }

  clearCamera(): void {
    this.assertActive();
    if (this.cameraOverride) this.changeCamera(null);
  }

  private changeCamera(pose: CameraPose | null, lens = this.lens, controls = this.camera): void {
    const previousPose = this.cameraOverride;
    const previousLens = this.lens;
    const previousControls = this.camera;
    this.cameraOverride = pose;
    this.lens = lens;
    this.camera = controls;
    try {
      this.renderCamera();
    } catch (error) {
      this.cameraOverride = previousPose;
      this.lens = previousLens;
      this.camera = previousControls;
      throw error;
    }
  }

  getCameraPose(): CameraPose {
    this.assertActive();
    const pose = this.cameraOverride;
    if (pose) return { position: [...pose.position], orientation: [...pose.orientation] };
    this.resolvePose();
    const { position, orientation } = composeCameraPose(this.compiled?.camera ?? null, this.camera);
    return {
      position: [...position],
      orientation: normalizeQuat(orientation) ?? failure('API-E004', 'Invalid camera orientation'),
    };
  }

  getCamera(): CameraView {
    this.assertActive();
    return copyCamera(this.effectiveCamera());
  }

  orbit(dx: number, dy: number): void {
    this.assertActive();
    if (this.cameraOverride) return;
    this.camera = orbitCamera(this.camera, dx, dy);
    this.renderCamera();
  }

  pan(dx: number, dy: number): void {
    this.assertActive();
    if (this.cameraOverride) return;
    this.resolvePose();
    this.camera = panCamera(
      this.effectiveCamera(),
      this.compiled?.camera ?? null,
      dx,
      dy,
      this.aspect(),
    );
    this.renderCamera();
  }

  zoom(delta: number): void {
    this.assertActive();
    if (this.cameraOverride) return;
    this.camera = zoomCamera(this.camera, delta);
    this.renderCamera();
  }

  resetCamera(): void {
    this.assertActive();
    this.changeCamera(null, defaultLens, createDefaultCamera());
  }

  resize(width: number, height: number, dpr = 1): void {
    this.assertActive();
    if (!isPositiveFinite(width) || !isPositiveFinite(height) || !isPositiveFinite(dpr)) return;
    this.backend?.resize(width, height, dpr);
    if (this.hostCanvas === null) this.viewport = [width, height];
    this.renderCamera();
  }

  private anchorFrames() {
    this.assertActive();
    this.resolvePose();
    if (!this.compiled) failure('API-E004', 'No compiled scene is available for anchor queries');
    return this.compiled.anchors;
  }

  getAnchors(name?: string): readonly Anchor[] {
    const anchors = this.anchorFrames();
    return (name === undefined ? anchors : anchors.filter((a) => a.name === name)).map(
      snapshotAnchor,
    );
  }

  getAnchor(name: string, index = 0): Anchor | null {
    const anchor = this.anchorFrames().find((a) => a.name === name && a.index === index);
    return anchor ? snapshotAnchor(anchor) : null;
  }

  getGeometry(): GeometryBuffers {
    this.assertActive();
    this.resolvePose();
    const compiled = this.compiled;
    if (compiled === null) failure('API-E004', 'No compiled scene is available for export');
    return snapshotPose(compiled.parts ?? [compiled.buffers], compiled.bones);
  }

  exportGLB(): Uint8Array {
    return exportGLB(this.getGeometry());
  }

  exportSTL(): Uint8Array {
    this.assertActive();
    this.resolvePose();
    const compiled = this.compiled;
    if (compiled === null) {
      failure('API-E004', 'No compiled scene is available for export');
    }
    if (compiled.parts)
      return encodeStl(joinGeometry(compiled.parts.map((part) => bakePose(part, compiled.bones))));
    return encodeStl(
      compiled.plan?.kind === 'bones'
        ? bakePose(compiled.buffers, compiled.bones)
        : compiled.buffers,
    );
  }

  exportPNG(width: number, height: number): Promise<Blob> {
    this.assertActive();
    this.resolvePose();
    const compiled = this.compiled;
    if (compiled === null || !this.backend?.isAvailable()) {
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
    this.updateDepth = 0;
    this.redrawPending = false;
    this.posePending = false;
    this.stopTimeline();
    this.progressCallbacks.clear();
    this.compiled = null;
    this.uploadedBuffers = null;
    this.uploadedParts = null;
    try {
      this.backend?.dispose();
    } catch {
      return;
    }
  }

  private aspect(): number {
    if (this.hostCanvas !== null) {
      const { width, height } = this.hostCanvas;
      return isPositiveFinite(width) && isPositiveFinite(height) ? width / height : 1;
    }
    return this.viewport[0] / this.viewport[1];
  }

  private cameraForFrame(aspect: number, compiled: CompiledState | null) {
    const lens = this.effectiveCamera(compiled);
    if (this.cameraOverride) return worldCameraFrame(this.cameraOverride, lens, aspect);
    const sceneCamera = compiled?.camera ?? null;
    return sceneCamera === null
      ? cameraFrame(lens, aspect)
      : sceneCameraFrame(sceneCamera, lens, aspect);
  }

  private frame(aspect = this.aspect(), compiled = this.compiled): RenderFrame {
    const camera = this.cameraForFrame(aspect, compiled);
    return {
      ...(this.uniforms.data ? { shaderInputs: this.uniforms.data.slice() } : {}),
      time: compiled?.time ?? 0,
      viewProjection: camera.viewProjection,
      cameraPosition: camera.cameraPosition,
      bones: compiled?.bones ?? [new Float32Array(IDENTITY_MATRIX)],
      ...(compiled !== null && compiled.lights.length > 0 ? { lights: compiled.lights } : {}),
    };
  }

  private renderCamera(): void {
    if (this.compiled === null) return;
    if (this.updateDepth > 0) {
      this.redrawPending = true;
      return;
    }
    if (!this.backend?.isAvailable()) return;
    this.ensureUploaded();
    this.backend.render(this.frame());
  }

  private ensureUploaded(force = false): void {
    if (!this.backend) return;
    if (this.compiled?.parts) {
      if (this.uploadedParts !== this.compiled.parts) {
        if (!this.backend.uploadParts) failure('ANIM-E006', 'Backend cannot submit geometry parts');
        for (const part of this.compiled.parts)
          assertMaterialSupport(part, this.backend.getCapabilities?.());
        this.backend.uploadParts(this.compiled.parts);
        this.uploadedParts = this.compiled.parts;
      }
      return;
    }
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

  private submitSample(next: CompiledState, previous: CompiledState): void {
    if (this.updateDepth > 0) {
      this.compiled = next;
      this.posePending = false;
      this.redrawPending = true;
      return;
    }
    if (this.backend?.isAvailable()) {
      try {
        if (next.parts) {
          if (!this.backend.uploadParts)
            failure('ANIM-E006', 'Backend cannot submit geometry parts');
          if (this.uploadedParts !== next.parts) {
            const previousParts = new Set(this.uploadedParts ?? []);
            for (const part of next.parts)
              if (!previousParts.has(part))
                assertMaterialSupport(part, this.backend.getCapabilities?.());
            this.backend.uploadParts(next.parts);
          }
        } else if (this.uploadedBuffers !== next.buffers) {
          assertMaterialSupport(next.buffers, this.backend.getCapabilities?.());
          this.backend.upload(next.buffers);
        }
        this.backend.render(this.frame(this.aspect(), next));
      } catch (error) {
        try {
          if (previous.parts) this.backend.uploadParts?.(previous.parts);
          else if (next.buffers !== previous.buffers || this.uploadedBuffers !== previous.buffers)
            this.backend.upload(previous.buffers);
          this.backend.render(this.frame(this.aspect(), previous));
        } catch {
          /* An unavailable device may prevent pixel recovery. */
        }
        if (error instanceof ModelerError) throw error;
        const code = (error as { readonly code?: unknown })?.code;
        failure(
          typeof code === 'string' && /^[A-Z]+-E[0-9]+$/.test(code) ? code : 'API-E004',
          error instanceof Error ? error.message : 'Animation submission failed',
        );
      }
      this.uploadedParts = next.parts ?? null;
      this.uploadedBuffers = next.parts ? null : next.buffers;
    } else {
      this.uploadedParts = null;
      this.uploadedBuffers = null;
    }
    this.compiled = next;
  }

  private resolvePose(): void {
    if (this.posePending && this.compiled) this.evaluateAt(this.compiled.time);
  }

  private evaluateAt(t: number, patch?: ReadonlyMap<string, LiveValue>): void {
    const compiled = this.compiled;
    if (compiled === null) return;
    if (compiled.plan !== null) {
      try {
        const liveValues = patch ?? compiled.liveValues;
        this.submitSample(
          { ...compiled, ...compiled.plan.sample(t, liveValues), liveValues, time: t },
          compiled,
        );
      } catch (error) {
        if (error instanceof ModelerError) throw error;
        if (error instanceof EvalFailure) failure(error.diagnostic.code, error.diagnostic.message);
        failure('API-E004', error instanceof Error ? error.message : 'Animation sampling failed');
      }
      return;
    }
    const recorded = evaluateForAnimation(compiled.scene, {
      params: this.params,
      seed: 0,
      t,
      rng: this.rng,
      fonts: compiled.fonts,
      ...(compiled.projections && { projections: compiled.projections }),
    });
    const evaluated = recorded.result;
    if (!evaluated.ok) {
      const diagnostic = evaluated.diagnostics[0];
      failure(diagnostic?.code ?? 'API-E004', diagnostic?.message ?? 'Evaluation failed');
    }
    if (!whollyDynamic(evaluated.stream, recorded.recording))
      failure('ANIM-E005', 'Rigid geometry appeared inside an explicit dynamic-only plan');
    const geometryKey = geometryInputKey(evaluated.stream);
    let buffers = compiled.buffers;
    if (geometryKey !== compiled.geometryKey) {
      const geometry = buildGeometry(evaluated.stream, {
        ...this.solidOptions,
        isosurfaces: compiled.scene.settings.isosurfaces,
        meshes: compiled.meshes,
        ...(compiled.heightMaps && { heightMaps: compiled.heightMaps }),
      });
      if (!geometry.ok)
        failure(
          geometry.diagnostics[0]?.code ?? 'API-E004',
          geometry.diagnostics[0]?.message ?? 'Geometry build failed',
        );
      buffers = geometry.buffers;
    }
    this.submitSample(
      {
        ...compiled,
        time: t,
        buffers,
        geometryKey,
        anchors: recorded.recording.anchors,
        lights: evaluated.stream.lights ?? [],
        camera: evaluated.stream.camera ?? null,
      },
      compiled,
    );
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
    this.redrawPending = false;
    this.posePending = false;
    this.stopTimeline();
    this.compiled = null;
    this.uploadedBuffers = null;
    this.uploadedParts = null;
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

export function compileOptions(options: CompileGeometryOptions) {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    failure('API-E004', 'ModelerOptions must be an object');
  }
  const { solidKernel, loadManifold } = options;
  if (solidKernel !== undefined && solidKernel !== 'native' && solidKernel !== 'manifold')
    failure('API-E004', 'Unknown solid kernel');
  if (
    (solidKernel === 'manifold' || loadManifold !== undefined) &&
    typeof loadManifold !== 'function'
  )
    failure('API-E004', 'Expected loadManifold function');
  const params = options.params === undefined ? {} : validateParams(options.params);
  if (options.resolver !== undefined) validateResolver(options.resolver);
  return { params, loader: solidKernel === 'manifold' ? loadManifold : undefined };
}

function viewInputs(options: CompileGeometryOptions, program?: BoundProgram) {
  return program
    ? { params: program.params, loader: program.geometryOptions.loadManifold }
    : compileOptions(options);
}

export function headless(options: CompileGeometryOptions, program?: BoundProgram) {
  const { params, loader } = viewInputs(options, program);
  if (options.time !== undefined && !Number.isFinite(options.time))
    failure('API-E004', 'seek time must be a finite number');
  let capture: ProjectionCapture | undefined;
  const requested = options.captureProjectionTargets;
  if (requested !== undefined) {
    if (!Array.isArray(requested)) failure('API-E004', 'Expected projection target names');
    const names = new Set<string>();
    for (let i = 0; i < requested.length; i++) {
      const name = Object.hasOwn(requested, i) ? requested[i] : undefined;
      if (typeof name !== 'string' || name.length === 0)
        failure('API-E004', 'Expected a nonempty projection target name');
      names.add(name);
    }
    capture = { names, targets: new Map() };
  }
  return new ModelerViewImpl(
    null,
    params,
    options.resolver,
    null,
    createDefaultScheduler(),
    options.fonts ?? {},
    options.meshes ?? {},
    options.heightMaps,
    loader,
    undefined,
    capture,
  );
}

export function sample(
  view: ModelerViewImpl,
  result: CompileResult,
  time: number | undefined,
): CompileGeometryResult {
  if (!result.ok) return { ...result, geometry: null, anchors: null };
  if (time !== undefined && time !== 0) view.seek(time);
  return {
    ok: true,
    geometry: view.getGeometry(),
    anchors: view.getAnchors(),
    ...(view.capture && { projectionTargets: view.capture.targets }),
    diagnostics: [],
  };
}

function compileError(error: unknown): CompileGeometryResult {
  if (!(error instanceof ModelerError)) throw error;
  return {
    ok: false,
    geometry: null,
    anchors: null,
    diagnostics: [{ code: error.code, message: error.message }],
  };
}

/** Compile and sample once without creating a canvas, renderer or playback loop. */
export function compileGeometry(
  source: string,
  options: CompileGeometryOptions = {},
): CompileGeometryResult {
  let view: ModelerViewImpl | undefined;
  try {
    view = headless(options);
    return sample(view, view.compile(source), options.time);
  } catch (error) {
    return compileError(error);
  } finally {
    view?.dispose();
  }
}

/** Await the selected solid kernel only when the evaluated scene needs it. */
export async function compileGeometryAsync(
  source: string,
  options: CompileGeometryOptions = {},
): Promise<CompileGeometryResult> {
  let view: ModelerViewImpl | undefined;
  try {
    view = headless(options);
    const time = options.time;
    return sample(view, await view.compileAsync(source), time);
  } catch (error) {
    return compileError(error);
  } finally {
    view?.dispose();
  }
}

function createCanvasBackend(
  canvas: HTMLCanvasElement,
  input: Pick<
    ModelerOptions,
    | 'planarReflection'
    | 'postShader'
    | 'auxiliaryImages'
    | 'surfaceShader'
    | 'shaders'
    | 'materialPreview'
    | 'images'
    | 'environmentMap'
    | 'shadows'
  >,
): RenderBackend {
  try {
    return createWebGL2Backend(canvas, {
      ...(input.environmentMap === undefined ? {} : { environmentMap: input.environmentMap }),
      ...(input.planarReflection === undefined ? {} : { planarReflection: input.planarReflection }),
      ...(input.postShader === undefined ? {} : { postShader: input.postShader }),
      ...(input.auxiliaryImages === undefined ? {} : { auxiliaryImages: input.auxiliaryImages }),
      ...(input.shadows === undefined ? {} : { shadows: input.shadows }),
      ...(input.images === undefined ? {} : { images: input.images }),
      ...(input.surfaceShader === undefined ? {} : { surfaceShader: input.surfaceShader }),
      ...(input.shaders === undefined ? {} : { shaders: input.shaders }),
      ...(input.materialPreview === undefined ? {} : { materialPreview: input.materialPreview }),
    });
  } catch (error) {
    const cause = error as { readonly code?: unknown; readonly message?: unknown };
    const code = typeof cause.code === 'string' ? cause.code : 'unknown';
    const detail = typeof cause.message === 'string' ? cause.message : String(error);
    failure('API-E005', `Unable to create the WebGL2 backend (${code}): ${detail}`);
  }
}

function hostUniforms(input: ModelerOptions | AsyncModelerOptions) {
  const values = new Uniforms(input.uniforms);
  if (
    values.data &&
    (!input.backend || typeof input.backend === 'string') &&
    !input.surfaceShader &&
    !input.postShader
  )
    failure('API-E004', 'Uniforms require a shader hook or injected backend');
  return values;
}

export function createModeler(input: ModelerOptions): ModelerView {
  return createView(input);
}

export function createView(input: ModelerOptions, program?: BoundProgram) {
  const { params, loader } = viewInputs(input, program);
  const uniforms = hostUniforms(input);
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
    backend = createCanvasBackend(
      canvas,
      uniforms.data
        ? {
            ...input,
            ...(input.surfaceShader
              ? { surfaceShader: uniforms.shader(input.surfaceShader, 'glsl') }
              : {}),
            ...(input.postShader ? { postShader: uniforms.shader(input.postShader, 'glsl') } : {}),
          }
        : input,
    );
  }

  return new ModelerViewImpl(
    backend,
    params,
    resolver,
    hostCanvas,
    scheduler,
    input.fonts ?? {},
    input.meshes ?? {},
    input.heightMaps,
    loader,
    uniforms,
  );
}

/** Prefer WebGPU raster without changing the synchronous WebGL2 entry point. */
export async function createModelerAsync(input: AsyncModelerOptions): Promise<AsyncModelerView> {
  return createViewAsync(input);
}

export async function createViewAsync(
  input: AsyncModelerOptions,
  program?: BoundProgram,
  stale?: () => boolean,
) {
  const { params, loader } = viewInputs(input, program);
  const uniforms = hostUniforms(input);
  const { element, backend = 'auto', scheduler, resolver, fonts = {}, meshes = {} } = input;
  if (scheduler !== undefined) validateScheduler(scheduler);
  if (
    !['auto', 'webgpu', 'webgl2'].includes(backend) ||
    'shaders' in input ||
    'materialPreview' in input
  )
    failure('API-E004', 'Expected an automatic or explicit built-in raster backend');
  const surface = input.surfaceShader;
  const post = input.postShader;
  for (const pair of [surface, post]) {
    if (
      pair !== undefined &&
      (!isPlainObject(pair) ||
        typeof pair.webgl2 !== 'string' ||
        !pair.webgl2.trim() ||
        typeof pair.webgpu !== 'string' ||
        !pair.webgpu.trim())
    )
      failure('API-E004', 'Expected GLSL and WGSL shader functions');
  }
  const postGLSL = post && uniforms.shader(post.webgl2, 'glsl');
  const glsl = surface && uniforms.shader(surface.webgl2, 'glsl');
  const canvas = resolveCanvas(element);
  // A retry must see the same pixels even if the caller mutates its table
  // while WebGPU is acquiring an adapter.
  const options = {
    ...(input.planarReflection === undefined ? {} : { planarReflection: input.planarReflection }),
    ...(input.auxiliaryImages === undefined ? {} : { auxiliaryImages: input.auxiliaryImages }),
    ...(post ? { postShader: uniforms.shader(post.webgpu, 'post') } : {}),
    ...(surface ? { surfaceShader: uniforms.shader(surface.webgpu, 'wgsl') } : {}),
    ...(input.environmentMap === undefined
      ? { materialPreview: true }
      : { environmentMap: input.environmentMap }),
    ...(input.shadows === undefined ? {} : { shadows: input.shadows }),
    ...(input.images === undefined ? {} : { images: input.images }),
  };
  const accepted = validateWebGPUOptions(options, !!uniforms.data);
  // Preserve the original coefficients for GL validation. Normalizing twice
  // can round a valid boundary offset outside the supported range.
  const plane = options.planarReflection ? options.planarReflection.plane : undefined;
  const mirror = accepted.effects?.mirror;
  const fallbackMirror = mirror && plane ? { ...mirror, plane: [...plane] as const } : mirror;
  const gpu =
    backend === 'webgl2'
      ? null
      : await tryWebGPUBackend(canvas, accepted, backend === 'auto', stale);
  if (stale?.()) {
    gpu?.dispose();
    failure('API-E009', 'Model disposed during renderer acquisition');
  }
  const renderer =
    gpu ??
    createCanvasBackend(canvas, {
      ...(accepted.environmentMap
        ? { environmentMap: accepted.environmentMap }
        : { materialPreview: true }),
      ...(fallbackMirror ? { planarReflection: fallbackMirror } : {}),
      ...(accepted.effects ? { auxiliaryImages: accepted.effects.auxiliary } : {}),
      ...(postGLSL ? { postShader: postGLSL } : {}),
      ...(glsl ? { surfaceShader: glsl } : {}),
      ...(accepted.shadows ? { shadows: accepted.shadows } : {}),
      ...(accepted.images ? { images: accepted.images } : {}),
    });
  try {
    const view = new ModelerViewImpl(
      renderer,
      params,
      resolver,
      canvas,
      scheduler ?? createDefaultScheduler(),
      fonts,
      meshes,
      input.heightMaps,
      loader,
      uniforms,
    );
    return Object.assign(view, { technology: gpu ? ('webgpu' as const) : ('webgl2' as const) });
  } catch (error) {
    renderer.dispose();
    throw error;
  }
}
