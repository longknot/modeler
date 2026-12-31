// Headless experiment. Uses the engine's projection resolver seam and passes
// immutable lowered input to a fresh world-space evaluation for each sample.
import { poseMatrix } from '../../src/animation/program.ts';
import { ModelerError } from '../../src/api/errors.ts';
import { createMulberry32 } from '../../src/api/rng.ts';
import { createSurfaceIndex } from '../../src/api/surface.ts';
import { EvalFailure } from '../../src/evaluator/errors.ts';
import { evaluate, evaluateForAnimation } from '../../src/evaluator/index.ts';
import { HeightError, snapshotHeightMaps } from '../../src/geometry/height-map.ts';
import { buildGeometry, joinGeometry } from '../../src/geometry/index.ts';
import { lowerProgram, parse } from '../../src/language/index.ts';

export function attempt(run) {
  try {
    return run();
  } catch (error) {
    if (error instanceof EvalFailure) return { ok: false, diagnostics: [error.diagnostic] };
    if (error instanceof HeightError || error instanceof ModelerError)
      return { ok: false, diagnostics: [{ code: error.code, message: error.message }] };
    throw error;
  }
}

export function compileModel(
  source,
  { params = {}, resolver, heightMaps } = {},
  ModelType = Model,
) {
  return attempt(() => {
    if (typeof source !== 'string') throw new ModelerError('API-E004', 'Expected MDG source');
    const parsed = parse(source);
    if (!parsed.ok) return { ok: false, diagnostics: parsed.diagnostics };
    const lowered = lowerProgram(parsed.ast, source, { params, resolver });
    if (!lowered.ok) return { ok: false, diagnostics: lowered.diagnostics };
    const scene = lowered.document.scene;
    const geometry = { isosurfaces: scene.settings.isosurfaces };
    if (heightMaps !== undefined) geometry.heightMaps = snapshotHeightMaps(heightMaps);
    return { ok: true, model: new ModelType(lowered, geometry) };
  });
}

function anchor({ name, index, frame }) {
  return {
    name,
    index,
    position: [...frame.position],
    rotation: [...frame.orientation],
    scale: frame.scale,
    matrix: poseMatrix(frame),
  };
}

function evaluation(t, projections) {
  return { seed: 0, t, rng: createMulberry32(), projections };
}

function build(stream, geometry) {
  const built = buildGeometry(stream, geometry);
  if (!built.ok) throw new EvalFailure(built.diagnostics[0]);
  return built.buffers;
}

export class Model {
  #scene;
  #geometry;
  #targets = new Map();
  #counts = { meshes: 0, indices: 0 };

  constructor(lowered, geometry) {
    this.#scene = lowered.document.scene;
    this.#geometry = geometry;
  }

  static resolver(model) {
    return { resolve: (name, stream) => model.#index(name, stream) };
  }

  stats() {
    return { ...this.#counts };
  }

  dispose() {
    this.#scene = null;
    this.#geometry = null;
    this.#targets.clear();
  }

  #active() {
    if (!this.#scene) throw new ModelerError('API-E004', 'Model disposed');
  }

  // Match isolatedGeometry's root settings for targets requested by name.
  #isolated(name) {
    const settings = {
      ...this.#scene.settings,
      startshape: name,
      lightRule: null,
      camerarule: null,
      cameraTarget: null,
    };
    const result = evaluate({ ...this.#scene, settings }, evaluation(0, null));
    if (!result.ok) throw new EvalFailure(result.diagnostics[0]);
    return result.stream;
  }

  #mesh(name, evaluateTarget) {
    this.#active();
    let target = this.#targets.get(name);
    if (!target) {
      // When MDG is first, the evaluator provides the isolated stream.
      const stream = evaluateTarget ? evaluateTarget() : this.#isolated(name);
      target = { buffers: build(stream, this.#geometry) };
      this.#counts.meshes++;
      this.#targets.set(name, target);
    }
    return target;
  }

  #index(name, stream) {
    const target = this.#mesh(name, stream);
    if (!target.index) {
      target.index = createSurfaceIndex(target.buffers);
      this.#counts.indices++;
    }
    return target.index;
  }

  surface(name) {
    return attempt(() => {
      this.#active();
      if (typeof name !== 'string' || !name)
        throw new ModelerError('API-E004', 'Expected a target name');
      this.#mesh(name);
      // Borrow by name. Holding this handle after dispose cannot pin the arrays.
      return {
        ok: true,
        value: {
          getGeometry: () => structuredClone(this.#mesh(name).buffers),
          raycast: (ray, options) => this.#index(name).raycast(ray, options),
          closestPoint: (point, options) => this.#index(name).closestPoint(point, options),
        },
      };
    });
  }

  sample({ time = 0 } = {}) {
    return attempt(() => {
      this.#active();
      if (!Number.isFinite(time) || time < 0)
        throw new ModelerError('API-E004', 'Invalid sample time');
      const { result, recording } = evaluateForAnimation(
        this.#scene,
        evaluation(time, Model.resolver(this)),
      );
      if (!result.ok) return { ok: false, diagnostics: result.diagnostics };
      return {
        ok: true,
        geometry: joinGeometry([build(result.stream, this.#geometry)]),
        anchors: recording.anchors.map(anchor),
        diagnostics: [],
      };
    });
  }
}
