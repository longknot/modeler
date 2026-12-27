---
name: evaluator-and-ir
description: Work on the intermediate representation and rule evaluator. Use when defining IR node kinds, rule expansion, weighted/hash selection, recursion, BFS/DFS, seeded RNG, or lowering AST to draw commands.
---

# Evaluator and IR

Owns `src/ir/`, `src/evaluator/`, `spec/0030-ir.md`, `spec/0040-evaluator.md`.

**Engine scope (ADR-0005, amended by `0070`).** Transforms live in `SceneDef` as
structured data. Evaluation samples explicit `t` for keyframe tracks; the DSL
has no implicit `t`. Repeat expressions and iterator clauses expand in the
evaluator; track rules capture `FRAME` keyframes. Params are bound during
lowering. The legacy quantized hash constants are specified in `spec/0040-evaluator.md`.

SPEC-0890. Connected clauses solve in the local coordinates of the driver,
replace its pose with the first guide intersection and apply the result once.
Report an unreachable guide as ANIM-E008.

SPEC-0900. When radius is absent, project onto the closest point of the open sampled guide. Break ties in traversal order. An empty guide reports ANIM-E008.

SPEC-0910. Preserve the optional iterator component in SceneDef v1. Select the resolved pose before inversion and suffix links. Keep inverse caches distinct for different selected tracks sharing a source.

SPEC-1010 binds BEZIERTO to seven numbers. Sample in profile evaluation
only. Finalize seams and normals per chain before rail warping or sweeping.
The 8192-sample limit covers the entire profile pass.

SPEC-1020. Keep Rule.cyclic and bound command sample metadata optional in SceneDef v1. Scope the clock to each invocation. Indexed construction and root track caching stay independent of the reading clock.

SPEC-1030. Cache arc-length resampling per source track and interval count within the evaluation pass. Resolve the whole polyline before applying selectors, inverse or suffix links. Keep guide endpoints available.

SPEC-1130. Validate shared rules after binding, following helpers and
profiles in their respective contexts. Keep RNG consumption and traversal
order intact. Whole placements may be pruned. Reject nested pruning with
`EVAL-E012`. Keep sweep ranges private to the evaluation recording.

SPEC-1160. Named tracks are resolved during lowering. Consume ordinary
iterator fields in SceneDef v1. Avoid recapturing keys through FRAME,
which can change the closing interval, sampling order or timing.

SPEC-1170. A connected expression generates one live forwarding rule
with a sequential selector per connect. Preserve the RNG sequence and
driver timing. Resolve all indexed guide keys including the return key
after any guide resampling, selection and inversion.

SPEC-1180. Canonicalize profile aliases in selectors and linerule before
shared validation. Emit the original rule name in SceneDef v1. Preserve
one profile evaluation per source per sample and seeded group selection.

SPEC-1190. Keep profileOperations in dependency order in SceneDef v1.
Evaluate named dependencies once per sample. Propagate varying profile
and shared checks. Validate polygonStarts in generated compound profiles.

SPEC-1260. Validate solidOperations in dependency order. Isolate each
demanded static source in its own command stream once per evaluation.
Emit placements in traversal order. Keep exact arithmetic in geometry.

## IR principles

- The IR is the only contract between language front-ends and the renderer.
- Explicit, serializable, versioned (`irVersion`). No DOM/GL/promises in the IR.
- Separate **scene definition** (rules, selectors, params) from **evaluation
  output** (concrete draw commands for a given time `t` and params).
- Represent geometry commands as a tagged union, not class instances.

## Retained execution (SPEC-0160)

The public evaluator remains the world-space semantic reference. Compile may
record a private immutable frame-operation DAG; the API replays it for eligible
camera/light/bone animation. Keep source ordering, shortest-path unit-quaternion SLERP (SPEC0570),
pass-local track/RNG context and normalization-on-consumption. Frame composition
and local translation use unit orientation; scalar scale is independent. Reuse
shared frame/track/camera helpers; do not add a second grammar evaluator.
Private plans stay outside serialized IR. Under SPEC-0820 only explicit
`dynamic` partitions can rebuild. Reject unsupported rigid dependencies with
`ANIM-E005` and missing mixed-part support with `ANIM-E006`. Preserve upload validation.

## Evaluator

- Deterministic given `(scene, params, rng seed, t)`. No `Math.random()`, no
  `Date.now()` in engine code.
- RNG is injected (`Rng` interface). Selection uses it; hashing uses a stable
  spatial hash (document the hash function in the spec).
- Support BFS and DFS expansion modes and the legacy selectors
  (`sequential`, `weight`, `depth`, `hash`, `autohash`).
- Enforce stack/depth limits; surface them as typed errors, never silent
  truncation.

## Tests

- Determinism: same seed -> byte-identical command stream across runs.
- Golden command-stream snapshots per fixture model.
- Selector/recursion unit tests tagged `[EVAL-RNNN]` / `[IR-RNNN]`.

## Checklist

- [ ] New IR kinds documented in spec + serialization round-trip test.
- [ ] RNG injected, never global.
- [ ] Determinism test added for new stochastic behavior.
- [ ] Depth/stack limits covered by a failing-path test.
