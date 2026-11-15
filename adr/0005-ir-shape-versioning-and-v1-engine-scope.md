# 0005 — IR shape, versioning, and v1 engine scope

- **Status:** Accepted
- **Date:** 2026-11-15
- **Deciders:** core
- **Related specs:** `spec/0030-ir.md`, `spec/0040-evaluator.md`,
  `spec/0070-animation.md`, `spec/0100-public-api.md`
- **Related ADRs:** `0002-authoring-strategy.md`,
  `0003-grammar-scope-and-preprocessor-deferral.md`

## Context

We need a stable IR contract and a first evaluator milestone. The preprocessor is
deferred (ADR-0003), so parameter/preset metadata is not available. Animation
depends on a renderer and a timeline that do not exist yet. Selection must be
reproducible for legacy parity.

## Decision

1. **IR shape.** The IR is `Document { irVersion, scene: SceneDef }` plus
   `CommandStream { irVersion, commands }`. `SceneDef` holds lowered rules,
   selectors, settings, and structured transforms; `CommandStream` holds the
   evaluated frames/commands for a given `(params, seed, t)`.
2. **Transforms live in the IR.** Transforms are stored as structured data
   (`{ key, value, unit? }`) in `SceneDef`, not only inside evaluated frames, so
   any front-end and the evaluator share one representation.
3. **Versioning.** `irVersion` is an integer (starting at `1`). Additive changes
   are allowed within a version, unknown fields are tolerated by consumers, and
   the version is bumped only for breaking changes.
4. **Static v1 evaluation.** The first evaluator milestone evaluates at `t = 0`
   only. `duration` may be parsed and stored, but time-dependent behavior is
   deferred with `ANIM` (`spec/0070-animation.md`).
5. **Params deferred with the preprocessor.** The evaluator accepts a params map
   of `number | boolean | string`, but v1 requires no param metadata, defaults, or
   presets. The public API returns empty metadata until `PRE` returns.
6. **Legacy hash selection.** `hash`/`autohash` use the legacy quantized spatial
   hash: quantize each coordinate as `round(v * 100000)` (cell size `1e-5`),
   bucket with `abs(73856093*qx + 19349663*qy + 83492791*qz) % 256`; `autohash`
   increments the lookup counter, `hash` does not. A zero total weight is an
   error (`EVAL-E004`), not a silent fallback.

## Alternatives considered

- **Store the AST in the IR.** Couples the engine to the parser and defeats the
  shared-IR goal. Rejected.
- **Semver strings for `irVersion`.** More machinery than needed for an internal
  format. Rejected.
- **Design a new spatial hash.** Would break parity for hash-based selectors.
  Rejected.
- **Silent/undefined zero-weight selection.** Legacy divides by the total and can
  produce `NaN`; we prefer a typed error. Rejected.
- **Include params/presets and animation in v1.** Adds a second front-end and a
  timeline before the core is proven. Rejected for sequencing (ADR-0003).

## Consequences

**Positive**

- One IR representation for transforms, front-ends, and evaluation.
- Bounded, deterministic v1 scope with explicit deferrals.
- Legacy-compatible hash selection supports parity work.
- Clear API behavior for deferred params and animation.

**Negative**

- IR v1 lacks params/shaders/animation fields; additive work is expected.
- Static evaluation means `duration` is parsed but unused until ANIM lands.
- The hash constants must be kept in sync with legacy if parity is required.

## Follow-ups

- Update `spec/0030`, `spec/0040`, `spec/0070`, `spec/0100` (done with this ADR).
- Revisit animation after the renderer milestone; un-defer `spec/0070`.
- Add parameter metadata when `spec/0020-preprocessor.md` returns.
- Add determinism tests for the documented hash constants.
