import { EvalFailure } from '../evaluator/errors.js';
import { isolatedGeometry, isolatedTrack } from '../evaluator/index.js';
import { SurfaceCache } from '../evaluator/projection.js';
import { initialize } from '../geometry/solids/manifold.js';
import type { CommandStream, RuleIterator } from '../ir/types.js';
import { ModelerError } from './errors.js';
import { type CollectedTrack, borrowTrack } from './model-track.js';
import {
  type BoundProgram,
  type ModelerViewImpl,
  bindProgram,
  compileOptions,
  createView,
  createViewAsync,
  finishSync,
  headless,
  sample,
} from './modeler.js';
import { createMulberry32 } from './rng.js';
import { validatePoint, validateRay } from './surface.js';
import type {
  AsyncAttachOptions,
  AsyncAttachedView,
  AttachOptions,
  AttachedView,
  CompileGeometryResult,
  CompileModelOptions,
  CompileModelResult,
  CompiledModel,
  Diagnostic,
  ModelResult,
  ModelSurface,
  ModelTrack,
  SampleOptions,
  SolidKernel,
} from './types.js';

type Failure = { ok: false; diagnostics: Diagnostic[] };
function failed(cause: unknown): Failure {
  const error = cause instanceof EvalFailure ? cause.diagnostic : cause;
  if (
    error &&
    typeof error === 'object' &&
    'code' in error &&
    typeof error.code === 'string' &&
    'message' in error &&
    typeof error.message === 'string'
  )
    return { ok: false, diagnostics: [{ code: error.code, message: error.message }] };
  return {
    ok: false,
    diagnostics: [
      { code: 'API-E005', message: error instanceof Error ? error.message : 'Backend failure' },
    ],
  };
}
function success<T>(value: T): ModelResult<T> {
  return { ok: true, value, diagnostics: [] };
}
function invalid(message: string): never {
  throw new ModelerError('API-E004', message);
}
function stale() {
  return new ModelerError('API-E009', 'Model disposed during operation');
}
function validateOptions(options: object, forbidden: readonly string[]) {
  if (!options || typeof options !== 'object' || Array.isArray(options))
    invalid('Expected options');
  for (const key of forbidden)
    if (Reflect.get(options, key) !== undefined) invalid(`Unexpected option ${key}`);
}
const bindingKeys = [
  'params',
  'resolver',
  'meshes',
  'heightMaps',
  'fonts',
  'solidKernel',
  'loadManifold',
];

/** Bind and snapshot an MDG program without traversing it or creating a renderer. */
export function compileModel(
  source: string,
  options: CompileModelOptions = {},
): CompileModelResult {
  try {
    validateOptions(options, ['time', 'captureProjectionTargets']);
    const { params, loader } = compileOptions(options);
    const tracks = new Map<string, RuleIterator>();
    const program = bindProgram(
      source,
      params,
      options.resolver,
      {
        meshes: options.meshes ?? {},
        heightMaps: options.heightMaps,
        fonts: options.fonts ?? {},
      },
      loader,
      tracks,
    );
    if (!program.ok) return program;
    return { ok: true, model: new Model(program, tracks), diagnostics: [] };
  } catch (error) {
    return failed(error);
  }
}

class Definitions {
  readonly surfaces: SurfaceCache;
  readonly collected = new Map<string, CollectedTrack>();
  readonly rules: Set<string>;
  readonly solids: Set<string>;
  constructor(
    readonly program: BoundProgram,
    readonly aliases: ReadonlyMap<string, RuleIterator>,
  ) {
    this.surfaces = new SurfaceCache(program.geometryOptions);
    const { scene } = program.lowered.document;
    this.rules = new Set(scene.rules.map((rule) => rule.name));
    this.solids = new Set(scene.solidOperations?.map((op) => op.name));
  }

  private evaluation() {
    return {
      t: 0,
      seed: 0,
      rng: createMulberry32(),
      params: this.program.params,
      fonts: this.program.fonts,
      projections: null,
    };
  }

  stream(name: string) {
    return isolatedGeometry(this.program.lowered.document.scene, name, this.evaluation());
  }

  collect(name: string) {
    const cached = this.collected.get(name);
    if (cached) return cached;
    const clause = this.aliases.get(name) ?? { name, mode: 'attach' };
    const track = isolatedTrack(this.program.lowered.document.scene, clause, this.evaluation());
    const entry = { track };
    this.collected.set(name, entry);
    return entry;
  }
}

function borrowSurface(name: string, lookup: () => Definitions): ModelSurface {
  return {
    getGeometry() {
      const d = lookup();
      return structuredClone(d.surfaces.mesh(name, () => d.stream(name)));
    },
    raycast(ray, options) {
      const d = lookup();
      const index = d.surfaces.index(
        name,
        () => d.stream(name),
        () => validateRay(ray, options),
      );
      return index.raycast(ray, options);
    },
    closestPoint(point, options) {
      const d = lookup();
      const index = d.surfaces.index(
        name,
        () => d.stream(name),
        () => validatePoint(point, options),
      );
      return index.closestPoint(point, options);
    },
  };
}

// Keep the public view independent of the reusable compilation machinery.
// Explicit forwarding also keeps private state and mutators off the object.
function playback(view: ModelerViewImpl, close: () => void): AttachedView {
  return {
    solidKernel: view.solidKernel,
    play: () => view.play(),
    pause: () => view.pause(),
    seek: (t) => view.seek(t),
    beginUpdate: () => view.beginUpdate(),
    endUpdate: () => view.endUpdate(),
    batch: (f) => view.batch(f),
    onProgress: (f) => view.onProgress(f),
    getParams: () => view.getParams(),
    getPresets: () => view.getPresets(),
    getParamValues: () => view.getParamValues(),
    getLiveParams: () => view.getLiveParams(),
    setLiveParams: (p) => view.setLiveParams(p),
    setProjection: (p) => view.setProjection(p),
    setFov: (f) => view.setFov(f),
    setUniforms: (p) => view.setUniforms(p),
    project: (p) => view.project(p),
    screenRay: (x, y) => view.screenRay(x, y),
    unprojectToPlane: (x, y, p) => view.unprojectToPlane(x, y, p),
    setCamera: (c) => view.setCamera(c),
    clearCamera: () => view.clearCamera(),
    getCameraPose: () => view.getCameraPose(),
    getCamera: () => view.getCamera(),
    orbit: (x, y) => view.orbit(x, y),
    pan: (x, y) => view.pan(x, y),
    zoom: (d) => view.zoom(d),
    resetCamera: () => view.resetCamera(),
    resize: (w, h, d) => view.resize(w, h, d),
    getAnchor: (n, i) => view.getAnchor(n, i),
    getAnchors: (n) => view.getAnchors(n),
    getGeometry: () => view.getGeometry(),
    exportGLB: () => view.exportGLB(),
    exportSTL: () => view.exportSTL(),
    exportPNG: (w, h) => view.exportPNG(w, h),
    dispose: close,
  };
}

class Model implements CompiledModel {
  readonly solidKernel: SolidKernel;
  #definitions: Definitions | null;
  #attached = new Set<ModelerViewImpl>();
  #pending = new Set<ModelerViewImpl>();
  constructor(program: BoundProgram, tracks: ReadonlyMap<string, RuleIterator>) {
    this.#definitions = new Definitions(program, tracks);
    this.solidKernel = program.geometryOptions.loadManifold ? 'manifold' : 'native';
  }

  #active() {
    if (!this.#definitions) throw new ModelerError('API-E001', 'Model disposed');
    return this.#definitions;
  }

  #definition(name: string, kind: 'track' | 'surface') {
    const d = this.#active();
    if (typeof name !== 'string' || !name) invalid('Expected a nonempty definition name');
    const extra = kind === 'surface' ? d.solids : d.aliases;
    if (name.includes('@') || (!d.rules.has(name) && !extra.has(name)))
      throw new ModelerError(
        kind === 'surface' ? 'EVAL-E001' : 'EVAL-E006',
        `Unknown ${kind} "${name}"`,
      );
    return d;
  }

  track(name: string): ModelResult<ModelTrack> {
    try {
      this.#definition(name, 'track').collect(name);
      return success(borrowTrack(name, () => this.#active().collect(name)));
    } catch (error) {
      return failed(error);
    }
  }

  // Keep the handle callback out of the mesh-building closure's scope.
  // Otherwise the borrowed handle can retain Definitions after disposal.
  #borrowSurface(name: string) {
    return success(borrowSurface(name, () => this.#active()));
  }

  surface(name: string): ModelResult<ModelSurface> {
    try {
      const d = this.#definition(name, 'surface');
      d.surfaces.mesh(name, () => d.stream(name));
      return this.#borrowSurface(name);
    } catch (error) {
      return failed(error);
    }
  }

  async surfaceAsync(name: string): Promise<ModelResult<ModelSurface>> {
    try {
      const d = this.#definition(name, 'surface');
      const loader = d.program.geometryOptions.loadManifold;
      let stream: CommandStream | undefined;
      const evaluate = () => {
        stream ??= d.stream(name);
        return stream;
      };
      try {
        d.surfaces.mesh(name, evaluate);
      } catch (error) {
        if (!(loader && error instanceof EvalFailure && error.diagnostic.code === 'API-E008'))
          throw error;
        try {
          await initialize(loader);
        } catch (cause) {
          if (!this.#definitions) throw stale();
          throw new ModelerError(
            'API-E008',
            cause instanceof Error ? cause.message : 'Manifold initialization failed',
          );
        }
        if (!this.#definitions) throw stale();
        d.surfaces.mesh(name, evaluate);
      }
      return this.#borrowSurface(name);
    } catch (error) {
      return failed(error);
    }
  }

  sample(options: SampleOptions = {}): CompileGeometryResult {
    let view: ModelerViewImpl | undefined;
    try {
      const d = this.#active();
      validateOptions(options, bindingKeys);
      view = headless(options, d.program);
      return sample(view, finishSync(view.prepareBound(d.program, d.surfaces)), options.time);
    } catch (error) {
      return { ...failed(error), geometry: null, anchors: null };
    } finally {
      view?.dispose();
    }
  }

  async sampleAsync(options: SampleOptions = {}): Promise<CompileGeometryResult> {
    let view: ModelerViewImpl | undefined;
    try {
      const d = this.#active();
      validateOptions(options, bindingKeys);
      const time = options.time;
      view = headless(options, d.program);
      const result = await view.finishAsync(
        view.prepareBound(d.program, d.surfaces),
        () => !this.#definitions,
      );
      if (!this.#definitions) throw stale();
      return sample(view, result, time);
    } catch (error) {
      return { ...failed(error), geometry: null, anchors: null };
    } finally {
      view?.dispose();
    }
  }

  #publish(view: ModelerViewImpl) {
    if (!this.#definitions) throw stale();
    this.#attached.add(view);
    return playback(view, () => {
      if (this.#attached.delete(view)) view.dispose();
    });
  }

  attach(options: AttachOptions): ModelResult<AttachedView> {
    let view: ModelerViewImpl | undefined;
    try {
      const d = this.#active();
      validateOptions(options, bindingKeys);
      view = createView(options, d.program);
      const result = finishSync(view.prepareBound(d.program, d.surfaces));
      if (!result.ok) return result;
      return success(this.#publish(view));
    } catch (error) {
      return failed(error);
    } finally {
      if (view && !this.#attached.has(view)) view.dispose();
    }
  }

  async attachAsync(options: AsyncAttachOptions): Promise<ModelResult<AsyncAttachedView>> {
    let view: Awaited<ReturnType<typeof createViewAsync>> | undefined;
    const closed = () => !this.#definitions;
    try {
      const d = this.#active();
      validateOptions(options, bindingKeys);
      try {
        view = await createViewAsync(options, d.program, closed);
      } catch (error) {
        throw closed() ? stale() : error;
      }
      if (closed()) throw stale();
      this.#pending.add(view);
      const result = await view.finishAsync(view.prepareBound(d.program, d.surfaces), closed);
      if (closed()) throw stale();
      if (!result.ok) return result;
      return success({ ...this.#publish(view), technology: view.technology });
    } catch (error) {
      return failed(error);
    } finally {
      if (view) {
        this.#pending.delete(view);
        if (!this.#attached.has(view)) view.dispose();
      }
    }
  }

  dispose() {
    if (this.#attached.size) invalid('Dispose attached views first');
    this.#definitions = null;
    for (const view of this.#pending) view.dispose();
    this.#pending.clear();
  }
}
