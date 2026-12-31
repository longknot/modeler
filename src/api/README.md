# api

Public `createModeler` factory, `ModelerView` lifecycle, params/presets, and
export surface.

Spec: `spec/0100-public-api.md`. Skill: `spec-driven-development` +
domain skills.

Typed, ESM-first, idempotent `dispose()`.

## Queryable models

[SPEC-1440](../../spec/1440-compiled-model.md) and
[ADR-0020](../../adr/0020-compiled-model-ownership.md) define the ownership
boundary. The [root examples](../../README.md#compile-once-and-query-the-model)
cover named queries, snapshots and attached views.

- `compileModel` owns bound inputs and the private table of resolved
  track aliases. A new compilation gets a new cache.
- `SurfaceCache` shares successful time-zero geometry and lazy spatial
  indices. `ProjectionTargets` records reachability per sample. Keep the
  one-shot compilation path free to transfer or release its buffers.
- `model-track.ts` queries isolated collections using the evaluator's
  existing timing and connection math. A scene always collects its own
  tracks, preserving selector history and deterministic seeks.
- `prepareBound` reuses the ordinary view admission and animation pipeline.
  Publish an attached view only after successful preparation. Release a
  provisional backend if the model closes while waiting.
