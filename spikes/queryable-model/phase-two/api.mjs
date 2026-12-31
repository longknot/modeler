import { closestPoint, firstIntersection } from '../../../src/animation/connect.ts';
import {
  interpolateFrame,
  inverseAttachment,
  resolvedKeys,
  sampleTrack,
  validateLiveConnections,
} from '../../../src/animation/tracks.ts';
import { ModelerError } from '../../../src/api/errors.ts';
import { createModeler } from '../../../src/api/modeler.ts';
import { createMulberry32 } from '../../../src/api/rng.ts';
import { EvalFailure } from '../../../src/evaluator/errors.ts';
import { EvalState } from '../../../src/evaluator/index.ts';
import { Model, attempt, compileModel as compile } from '../model.mjs';

export function compileModel(source, options) {
  return compile(source, options, QueryModel);
}

function invalid(message) {
  throw new ModelerError('API-E004', message);
}

// Keep only a lookup on the handle. Disposal can release even a large guide.
function borrow(lookup, name) {
  function read(run) {
    const entry = lookup(name);
    try {
      return structuredClone(run(entry));
    } catch (error) {
      if (error instanceof EvalFailure)
        throw new ModelerError(error.diagnostic.code, error.message);
      throw error;
    }
  }
  function keys(entry) {
    entry.keys ??= resolvedKeys(entry.track);
    return entry.keys;
  }
  function query(center, intersect, radius) {
    return read((entry) => {
      if (
        !Array.isArray(center) ||
        center.length !== 3 ||
        !Array.from(center).every(Number.isFinite)
      )
        invalid('Expected a finite 3D point');
      if (intersect && !(Number.isFinite(radius) && radius >= 0)) invalid('Invalid radius');
      const guide = keys(entry);
      if (!guide.length) return null;
      try {
        const { a, b, fraction } = intersect
          ? firstIntersection(center, guide, radius, name)
          : closestPoint(center, guide, name);
        return interpolateFrame(a, b, fraction);
      } catch (error) {
        if (error instanceof EvalFailure && error.diagnostic.code === 'ANIM-E008') return null;
        throw error;
      }
    });
  }
  return {
    keys: () => read(keys),
    sampleTime: (t) =>
      read(({ track }) => {
        if (!Number.isFinite(t) || t < 0) invalid('Invalid sample time');
        return sampleTrack(track, t);
      }),
    closestPoint: (center) => query(center, false),
    firstIntersection: (center, radius) => query(center, true, radius),
  };
}

class QueryModel extends Model {
  #lowered;
  #geometry;
  #tracks = new Map();
  #views = new Set();

  constructor(lowered, geometry) {
    super(lowered, geometry);
    this.#lowered = lowered;
    this.#geometry = { ...geometry, meshes: {} };
  }

  #active() {
    if (!this.#lowered) invalid('Model disposed');
  }

  #lookup(name) {
    this.#active();
    if (typeof name !== 'string' || !name) invalid('Expected a track name');
    if (name.includes('@')) throw new ModelerError('EVAL-E006', 'Unknown track');
    const cached = this.#tracks.get(name);
    if (cached) return cached;
    // A definition starts with its own selectors. Never install this result
    // into the evaluator for a scene or even a different named definition.
    const { resolved, document } = this.#lowered;
    const source = resolved?.get(name)?.operand ?? { name };
    const state = new EvalState(document.scene, {
      seed: 0,
      t: 0,
      rng: createMulberry32(),
      projections: Model.resolver(this),
    });
    const track = state.clauseTrack({
      name: source.name,
      mode: 'attach',
      component: source.component,
      intervals: source.intervals?.value,
    });
    validateLiveConnections(track);
    const entry = { track: source.inverse ? inverseAttachment(track) : track };
    this.#tracks.set(name, entry);
    return entry;
  }

  surface(name) {
    if (typeof name !== 'string' || !name.includes('@')) return super.surface(name);
    return attempt(() => {
      this.#active();
      throw new ModelerError('EVAL-E001', 'Unknown surface');
    });
  }

  track(name) {
    return attempt(() => {
      this.#lookup(name);
      return { ok: true, value: borrow((key) => this.#lookup(key), name) };
    });
  }

  attach({ backend, element } = {}) {
    return attempt(() => {
      this.#active();
      const view = createModeler({ backend, element });
      try {
        const result = view.attachPrepared(this.#lowered, this.#geometry, Model.resolver(this));
        if (!result.ok) return result;
        const value = {};
        for (const method of [
          'resize',
          'seek',
          'setCamera',
          'getCameraPose',
          'setLiveParams',
          'getLiveParams',
          'getAnchor',
          'getAnchors',
          'project',
        ]) {
          value[method] = view[method].bind(view);
        }
        value.dispose = () => {
          if (this.#views.delete(view)) view.dispose();
        };
        this.#views.add(view);
        return { ok: true, value };
      } finally {
        if (!this.#views.has(view)) view.dispose();
      }
    });
  }

  dispose() {
    if (this.#views.size) invalid('Dispose attached views first');
    this.#tracks.clear();
    this.#lowered = null;
    this.#geometry = null;
    super.dispose();
  }
}
