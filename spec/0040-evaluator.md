---
id: SPEC-0040
title: Rule Evaluator
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-12-30
---

# SPEC-0040 — Rule Evaluator

## Summary

[SPEC-1030](1030-track-resampling.md) — Resample by distance before iterator composition and suppress repeated closing placements.

[SPEC-1020](1020-local-sampling.md) — Scope timed attachments to sampled invocations and wrap explicitly cyclic tracks.

[SPEC-1010](1010-bezier-profiles.md) — Sample BEZIERTO in profile evaluation before standard sweep construction.

Defines how a `SceneDef` is expanded into a `CommandStream` for a given
`(params, seed, t)`: rule selection, recursion, traversal mode, frame-stack
execution of the v1 drawable commands, isosurface command emission, and limits.

## Motivation

The legacy evaluator embeds selection, randomness, recursion, and turtle state
in parser classes. We define it independently so determinism, ordering, and
limits are explicit and testable without a renderer.

## Goals and Non-goals

**Goals**

- Deterministic evaluation from an injected RNG and clock-independent `t`.
- Support the v1 selectors `sequential`, `weight`, `depth`, `hash`, and
  `autohash`, plus the default weighted strategy.
- Explicit depth/stack limits as typed errors.
- Execute the v1 turtle commands into `vertex`/`segment` IR commands and emit
  `isosurface` commands for defined isosurface names.
- Expand legacy repeat expressions and iterator clauses, including keyframe
  track attachment at the current `t`.

**Non-goals**

- Building geometry buffers, normals, winding, bones, or blending easing
  (`GEO`); the evaluator emits frames, `GEO` converts them to buffers.
- Rendering (`RND`) and timeline playback (`ANIM`); the evaluator only samples
  track rules at the supplied `t`.

## Terminology

| Term | Meaning |
| --- | --- |
| Selector | Strategy choosing a rule alternative. |
| Traversal | BFS or DFS expansion order. |
| Frame | Turtle state carried through expansion (`position`, `orientation`, `scale`, `color`, `weight`). |
| Rule group | All `SceneDef.rules` entries with the same `name`, in declaration order. |
| Invocation | A command whose name matches a rule group, an isosurface definition, or a drawable. |
| Drawable | A command with a name from the v1 drawable set (see `LANG`). |
| Isosurface | A `SceneDef.settings.isosurfaces` definition; invoking it emits an `isosurface` command. |
| Frontier | Rule invocations that have been scheduled but not completed. |

## Requirements

Native BALL is extended by [SPEC-0210](0210-analytic-ball.md): the built-in
command, evaluated ball variant, optional analytic geometry metadata and portable
fallback/retained-animation semantics supplement the contracts below.

- **EVAL-R001** (MUST) Evaluation MUST be a pure function of
  `(scene, params, seed, t)`; identical inputs MUST produce an identical
  `CommandStream`. All selector state, hash state, and the injected RNG are
  reset at the start of each call.
- **EVAL-R002** (MUST) The evaluator MUST implement the selectors `sequential`,
  `weight`, `depth`, `hash`, and `autohash` with the semantics below. A rule
  group without a selector declaration MUST use the `weight` strategy.
- **EVAL-R003** (MUST) BFS and DFS traversal MUST be supported and MUST produce
  the documented command order. A `null` `settings.evalmode` defaults to `dfs`.
- **EVAL-R004** (MUST) The evaluator MUST accept an injected `Rng` (reset with
  the supplied seed) and MUST NOT use `Math.random()` or wall-clock time.
- **EVAL-R005** (MUST) Exceeding the configured depth or stack limit MUST raise a
  typed error (`EVAL-E003`) naming the rule, never silently truncate.
- **EVAL-R006** (MUST) Evaluation MUST accept a finite `t` and MUST use it only
  to sample attached keyframe tracks. Scenes without track attachment MUST
  remain independent of `t`. `duration` MAY be stored but MUST NOT bound or
  otherwise change command generation.
- **EVAL-R007** (MUST) `hash`/`autohash` MUST use the documented quantized
  spatial hash, and a zero total weight in a `weight` selection MUST produce
  `EVAL-E004` rather than a silent fallback or `NaN`.
- **EVAL-R008** (MUST) The evaluator MUST accept a params map of
  `number | boolean | string | Quat` but MUST NOT require or apply parameter metadata,
  defaults, or presets; lowering binds them into `SceneDef.paramValues`
  (`SPEC-0025`, `IR-R020`). The evaluator's `params` option MUST NOT itself
  change output; all binding and `$name` resolution happen during lowering.
- **EVAL-R009** (MUST) The evaluator MUST execute the v1 drawable commands
  (`VERTEX`, `LINETO`, `SLINETO`, `BLENDTO`, `MOVETO`, `ALINETO`, `AMOVETO`,
  `FRAME`, `NEWLINE`, `PUSH`, `POP`, `RESET`, `HASH`, `FACENORMALS`,
  `WORLDTRANSFORM`, `SQRDIR`, `DEBUG`) as specified below, emitting `vertex`,
  `segment`, and `isosurface` commands in expansion order. For an invocation
  named `n`, resolution MUST be: (1) exact rule-group name `n`; (2) an exact,
  case-sensitive definition name `n` in `SceneDef.settings.isosurfaces` (the
  last duplicate wins), emitting `{ kind: 'isosurface', name: n, frame }` with
  the body-transformed frame; (3) the case-insensitive built-in drawable
  `n.toUpperCase()`; otherwise `EVAL-E006`. `POP` on an empty frame stack MUST
  produce `EVAL-E007`.
- **EVAL-R010** (MUST) `evaluate` MUST return invalid scenes and options as
  typed diagnostics (`EVAL-E001`–`EVAL-E011`) and MUST NOT throw for
  user-supplied `SceneDef` or `EvalOptions` values. `EVAL-E008` covers
  structurally invalid input, invalid `evalmode`/`wrapmode` values, and
  otherwise unclassifiable evaluation failures.
- **EVAL-R011** (MUST) A shape command whose name exactly matches a rule group
  MUST be treated as a rule invocation: its optional body transforms apply to a
  copy of the current frame, the selected rule executes at `depth + 1`, and
  traversal/limit rules apply exactly as for the startshape invocation. A
  reference with no matching rule group, isosurface, or drawable MUST produce
  `EVAL-E006`.
- **EVAL-R012** (MUST) Rule-reference resolution MUST be deterministic and
  case-sensitive: `TREE` and `tree` are distinct rule names, and the same
  `SceneDef`/seed/`t` MUST always resolve each reference to the same rule
  group.
- **EVAL-R013** (MUST) A repeat item MUST execute its target once before the
  loop when `includeZero` is true, then execute its transform list followed by
  the target `iterations` times. Each transform value is divided by `total`
  before application; scale uses `pow(value, 1 / total)`. Frame changes made by
  the target persist into the next iteration. `iterations > maxiter` is
  `EVAL-E011`.
- **EVAL-R014** (MUST) A rule's iterator clauses MUST be processed in source
  order before its body. An `attach` clause applies the named track's frame at
  the current iterator index when inside an `iterate` clause, otherwise at
  `options.t`. An `iterate` clause executes the remaining clauses and body once
  per track frame, each iteration starting from the pre-clause frame; it does
  not emit geometry itself. Unknown iterator names are `EVAL-E006`.
- **EVAL-R016** (MUST) When `settings.linerule` is non-null, the evaluator MUST
  run an independent profile pass at `t` with its own RNG/selector/hash/frontier
  state. It MUST collect `VERTEX` emissions as local profile points, apply
  `CLOSE`/`CAP` markers, ignore geometry/light/camera output, and expose the
  profile as `CommandStream.lineProfile`. `CAP` without `CLOSE` is `GEO-E005`;
  an unknown line rule is `EVAL-E009`.
- **EVAL-R017** (MUST) When any line profile is active—`settings.linerule` is
  non-null or any IR `CommandInvocation` with a present `profile` exists in a
  rule reachable from `settings.startshape` through command invocations, without
  depending on what is emitted at `t` (`SPEC-0126`)—segment commands MUST carry a
  monotonic non-negative `path` id.
  `MOVETO`, `AMOVETO`, `NEWLINE`, and `RESET` start a new path; `PUSH`/`POP` and
  ordinary transforms do not. With no active line profile, segments MUST NOT
  carry `path`.
- **EVAL-R015** (MUST) Evaluating a rule as a track MUST collect each `FRAME`
  capture in evaluation order, processing the track rule's own iterator
  clauses before its body and applying the same clause rules to nested rule
  invocations. Only `FRAME` drawables contribute frames; all other drawables and
  isosurfaces are ignored entirely, including their frame effects. A track's
  rate is its rule `fps`, else `settings.fps`, else `24`; frame `i` is at
  `i / rate`. At most `maxiter` frames are generated. Recursion beyond the
  evaluator depth limit or a host-safe track depth cap of `1000` is
  `EVAL-E003`; a recursive track cycle is also `EVAL-E003`. Sampling at `t`
  clamps to the first/last frame and interpolates position, scale, color, and
  weight linearly and orientation by shortest-path unit-quaternion SLERP (SPEC0570). Track generation and
  sampling MUST be deterministic.

## Grammar and Interface

[SPEC-1320](1320-named-invocations.md) extends this contract. Selected named calls record their entry frame in execution order. Standalone markers preserve the drawing frame and continuation.

SPEC-0890. Solve each link in driver coordinates and apply the final guide pose once to the caller.

SPEC-0910 selects the requested field after sampling and before inversion and suffix links.

SPEC-0880. After selecting the indexed or timed pose, apply its inverse for a marked iterator clause. The order and indices stay unchanged.

```ts
export interface Rng {
  /** Reset the generator so that the next call reproduces the stream for seed. */
  reset(seed: number): void;
  /** Next value in [0, 1). */
  next(): number;
}

export interface EvalLimits {
  /** Maximum rule invocation depth; the startshape rule is depth 0. */
  readonly depth: number;
  /** Maximum frontier size including the currently executing invocation. */
  readonly stack: number;
}

export interface EvalOptions {
  readonly params?: Readonly<Record<string, number | boolean | string | Quat>>;
  readonly seed: number;
  readonly t: number;
  readonly rng: Rng;
  readonly limits?: Partial<EvalLimits>;
}

export interface EvalDiagnostic {
  readonly code: string;
  readonly message: string;
  readonly rule?: string;
}

export type EvalResult =
  | { readonly ok: true; readonly stream: CommandStream; readonly diagnostics: readonly [] }
  | {
      readonly ok: false;
      readonly stream: null;
      readonly diagnostics: readonly EvalDiagnostic[];
    };

export function evaluate(scene: SceneDef, options: EvalOptions): EvalResult;
```

Default limits are `{ depth: 10000, stack: 1000000 }` (legacy
`GlobalMaxDepth`/`GlobalStackSize`).

## Semantics

### Rule groups, selection, and state

- Rules are grouped by name in declaration order. Selectors are matched by the
  same name; a group without a selector uses `weight`.
- Every call to `evaluate` starts from fresh state: `rng.reset(options.seed)`,
  sequential cursors reset to `0`, and the spatial hash table is empty.
- Selector state is **pass-local** (`ADR-0010`). Geometry, lights, and a future
  scene camera each run as a separate pass with its own RNG stream reset from the
  same seed, sequential cursors, hash/autohash tables, and depth/frontier state.
  Passes MUST NOT affect each other's selections.
- `sequential` is a stateful traversal selector: within one pass it depends on
  invocation order. It is deterministic but not compositional. Auxiliary passes
  SHOULD prefer `weight`, `hash`, `autohash`, or `depth`.
- Track collection is available to any pass. The geometry pass uses geometry
  state; light, camera, and target passes use their own pass-local state. Fully
  independent track sampling across passes remains a separate decision.
- Rule weights are read as declared. `weight` selection rejects negative or
  non-finite weights (`EVAL-E005`).
- `sequential` ignores weights. Each selection returns the next rule in
  declaration order and advances the group's cursor. When the cursor passes the
  last rule, `settings.wrapmode` applies: `repeat` restarts at `0`; `clamp`
  returns the last rule; `none` returns no rule (the invocation expands to
  nothing). A `null` wrapmode behaves as `clamp`.
- `weight` selects a rule by normalized weights. Let `total` be the sum of the
  group's weights; `total === 0` is `EVAL-E004`. Let `x = rng.next() * total`
  and return the first rule whose running cumulative weight is strictly greater
  than `x`; if floating-point rounding leaves no such rule, return the last
  rule. An `Rng.next()` value outside `[0, 1)` is `EVAL-E005`.
- `depth` lets `x` be the current invocation depth (startshape `0`). It returns
  the first rule in declaration order with `weight >= x`. If none qualifies,
  wrapmode `none` expands to nothing; otherwise the last rule is returned.
- `hash`/`autohash` quantize each current position coordinate as
  `round(v * 100000)`, bucket with
  `abs(73856093*qx + 19349663*qy + 83492791*qz) % 256`, and look up an entry by
  exact quantized `(qx, qy, qz)`. An unseen position has count `0`. `hash`
  returns the stored count without creating or incrementing an entry.
  `autohash` returns the pre-visit count, then creates the entry with count `1`
  (if unseen) or increments it. Let `x` be that pre-visit count and select the
  first rule whose `weight >= x`, falling back by wrapmode as for `depth`.
  The hash table is shared by all rule groups within one `evaluate` call.
- A selection that returns no rule is not an error; the invocation produces no
  commands and no children.

### Traversal and command order

- `dfs` executes a selected rule body immediately; children are expanded
  depth-first in body order. `bfs` enqueues child invocations in body order and
  executes them FIFO after the current body completes. In both modes, drawable
  commands execute immediately while their containing body is being walked.
- A rule body starts from a copy of the invoking frame; frame changes inside a
  body never leak back to the caller.
- A transform item mutates the current frame immediately and affects subsequent
  items in the same body (and child invocations made from it).
- An invocation with a body applies that body's transforms to a copy of the
  current frame before selecting and executing the child rule. Rule-group names
  are matched case-sensitively (per `LANG-R011`); only drawable command names are
  case-insensitive.
- The invocation depth of the startshape rule is `0`; a child invoked from a
  body has depth `parent + 1`.
- The frontier contains every live, non-pruned scheduled-but-incomplete invocation
  (SPEC-0150 EVAL-R020). A call fails
  with `EVAL-E003` when an invocation depth exceeds `limits.depth` or the
  frontier exceeds `limits.stack`. DFS expansion uses an explicit task stack so
  the documented default depth is reachable without relying on the host call
  stack.
- A command naming a rule group resolves before isosurface and drawable
  resolution (`EVAL-R009`). An undeclared reference is `EVAL-E006`; it is not
  ignored.
- `seed` and `t` MUST be finite numbers, `rng` MUST implement `reset`/`next`,
  `params` MUST be an object whose values are `number | boolean | string | Quat`, and
  `limits` values MUST be finite numbers; violations are `EVAL-E008`. `rng` is
  structural, so any object implementing `reset`/`next` is accepted.

### Frames and transforms

- The root frame is position `[0, 0, 0]`, orientation `[0, 0, 0, 1]`
  (Hamilton quaternion `(x, y, z, w)`), scale `1`, colour `[0, 0, 0, 0]`, and
  weight `[0, 0, 0, 0]`.
- `x`/`y`/`z` translate by the value along the frame's local axes (the offset is
  multiplied by current signed frame.scale, rotated by the current orientation,
  and added to position; SPEC-0150 EVAL-R019).
- `rx`/`ry`/`rz` post-multiply the orientation by the corresponding local
  rotation quaternion. Transform values are canonical radians in the IR;
  `Transform.unit` is provenance only.
- `s` multiplies the uniform scale. `R`/`G`/`B`/`A` add to the colour channels;
  `u`/`v`/`H`/`L` add to the weight components.
- Transform items appear in source order and are applied in that order.
  Unrecognized transform keys are ignored for additive forward compatibility.

### Repeats and iterator clauses

- A repeat item executes its target shape `iterations` times. If
  `includeZero` is true, the target executes once first with no repeat
  transforms. On each loop iteration the repeat's transforms are applied in
  source order to the current frame, with each value divided by `total`
  (scale uses `pow(value, 1 / total)`), then the target executes. The target is
  a shape, so it may contain transforms, commands, rule invocations, or another
  repeat. Frame mutations from the target persist into the next iteration.
- Repeat counts are already resolved integers (`IR-R022`/`IR-R025`). A count
  above `maxiter` is `EVAL-E011`.
- A rule's iterator clauses are applied before its body, in source order.
  `attach` (`:`) samples the named track; `iterate` (`*`) expands the remaining
  clauses and body once per track frame.
- Inside an `iterate` expansion, `attach` samples the track frame at the current
  iterator index, not at `t`; missing indices apply no transform. Outside an
  iterate expansion, `attach` samples at `options.t`.
- Each `iterate` iteration starts from a copy of the frame at the clause
  boundary, applies that track frame, then processes remaining clauses and the
  body. Body frame mutations do not leak into the next iteration. An empty
  track produces no iterations. Iterator expansion uses the same depth and no
  additional frontier entries.
- Applying a track frame adds its local position after caller-scale multiplication and caller rotation, post-multiplies its
  orientation, multiplies scale, and adds color and weight.

### Keyframe tracks

- Track rules are evaluated on demand from the rule group named by an iterator
  clause. Their own iterator clauses and nested rule invocations are processed
  before collecting `FRAME` snapshots. Ordinary drawables and isosurfaces in a
  track rule produce no commands and do not change the track frame. Rule
  recursion and repeat expansion still apply.
- Recursive track collection is bounded by the evaluator depth limit, a
  host-safe depth cap of `1000`, and a recursion-cycle check; violations are
  `EVAL-E003`. `maxiter` bounds the number of collected frames.
- A track's rate is the selected rule's `fps`, otherwise `settings.fps`,
  otherwise `24`. Frame `i` has time `i / rate`. The selected rule's `fps`
  governs the whole track.
- At most `settings.maxiter` frames are generated (default `10000`). A track
  with no `FRAME` has no frames; `attach` at `t` then applies no transform.
- Sampling clamps to the first/last frame. Between frames, position, scale,
  color, and weight are linearly interpolated; orientation is interpolated
  by shortest-path unit-quaternion SLERP (SPEC0570). Sampling is pure and deterministic.
- Track generation may consume selector/RNG state in evaluation order; the same
  scene, seed, and `t` MUST produce the same tracks and command stream.

### Drawable commands

- `VERTEX`, with or without a body, emits a `vertex` command for the frame after
  any body transforms and leaves the turtle position unchanged.
- `LINETO`, `SLINETO`, `BLENDTO`, `ALINETO`, and `AMOVETO` emit a `segment` from
  the pre-command frame to the frame after body transforms, then make that
  post-command frame current. The emitted segment carries `command` set to the
  uppercase drawable name so `GEO` can distinguish `BLENDTO`. A body-less
  segment is zero-length; `GEO` decides whether to skip it.
- `MOVETO` makes the frame after body transforms current without emitting.
- `FRAME` applies body transforms to the current frame and emits nothing.
- `NEWLINE` is a no-op for v1 evaluation (segment continuity is a `GEO`
  concern).
- `PUSH` saves a copy of the current frame. `POP` restores the most recent saved
  frame, or fails with `EVAL-E007`. `RESET` restores the root frame and clears
  the saved-frame stack.
- `HASH` performs an `autohash` lookup/increment at the current position and
  emits nothing. `FACENORMALS`, `WORLDTRANSFORM`, `SQRDIR`, and `DEBUG` are
  accepted no-ops in v1.
- Built-in command names are case-insensitive. Rule-group and isosurface names
  are matched exactly and case-sensitively. Resolution order is rule group,
  then isosurface definition, then built-in drawable, so an exact rule group or
  definition shadows a same-named drawable and an isosurface definition shadows
  a case-insensitive drawable match. A command that matches none of the three
  is `EVAL-E006`. Duplicate isosurface definitions resolve to the last one in
  declaration order.
- An isosurface command applies its body transforms to the current frame, emits
  `{ kind: 'isosurface', name, frame }`, and leaves the turtle frame unchanged
  (like `VERTEX`). `name` is the source invocation name (not uppercased). v1
  uses `isoValue = 0`; definitions cannot override it.
- A command body is applied as transforms before the operation for `VERTEX`,
  segment commands, `MOVETO`, `FRAME`, `HASH`, and isosurface commands. `PUSH`
  saves the body-transformed frame. `POP`, `RESET`, `NEWLINE`, and the no-op
  commands ignore their body.

## IR Mapping

Produces the `CommandStream` defined by `spec/0030-ir.md`. The evaluator emits
`{ kind: 'vertex', frame }`, `{ kind: 'segment', from, to, command }`, and
`{ kind: 'isosurface', name, frame }` commands with no source spans. Isosurface
geometry is produced by `GEO`/`ISO` (`spec/0050`, `spec/0080`).

## Errors and Edge Cases

- Missing/`null` `startshape`, or a startshape with no matching rule group →
  `EVAL-E001`.
- Unknown selector strategy → `EVAL-E002`.
- Depth/stack overflow → `EVAL-E003`, with `rule` naming the invocation.
- Zero total weight in `weight` selection → `EVAL-E004`.
- Negative/non-finite rule weight, or `Rng.next()` outside `[0, 1)` →
  `EVAL-E005`.
- Command that matches no rule group, isosurface definition, or built-in
  drawable → `EVAL-E006`.
- `POP` on an empty frame stack → `EVAL-E007`.
- Structurally invalid `SceneDef`/`EvalOptions`, invalid `evalmode`/`wrapmode`,
  or an unclassifiable input failure → `EVAL-E008`.
- An iterator clause naming an undeclared track rule → `EVAL-E006`.
- Unknown `linerule`, explicit line profile, `lightrule`, `camerarule`, or
  `cameratarget` rule name → `EVAL-E009`.
- More than the supported number of lights → `EVAL-E010`.
- A repeat iteration count above `settings.maxiter` → `EVAL-E011`.
- Duplicate rule names are permitted (they form a rule group); declaration order
  is preserved. No `SceneDef` input throws.

## Acceptance Criteria

```gherkin
Given the same scene, seed, params, and t
When evaluate runs twice with the same Rng instance
Then both CommandStreams are deeply equal

Given a sequential rule group with three rules and wrapmode repeat
When it is invoked four times
Then the selected rules are the first, second, third, first

Given alternatives whose weights sum to zero
When a weight selection runs
Then it returns EVAL-E004

Given a rule exceeding the depth limit
When evaluate runs
Then it returns EVAL-E003 with the rule name

Given a scene whose startshape is absent
When evaluate runs
Then it returns EVAL-E001

Given a scene with a POP command before any PUSH
When evaluate runs
Then it returns EVAL-E007

Given a scene without iterator clauses and the same seed
When evaluate runs at different t values
Then both CommandStreams are identical

Given `8/8*[rz 360] VERTEX{x 1}`
When evaluate runs
Then the body executes 9 times and the rotation advances by 45 degrees per
iteration

Given `rule S * PATH { VERTEX }` with a three-frame `PATH`
When evaluate runs
Then the body executes three times

Given `rule S : PATH { VERTEX }` and a two-frame `PATH` at t between frames
When evaluate runs
Then the vertex receives the interpolated track transform

Given a rule body that invokes another rule
When evaluate runs
Then the nested rule expands with the invoking frame and depth + 1

Given a recursive tree with a depth guard
When evaluate runs
Then it terminates deterministically and emits the expected lines

Given a rule reference `missing`
When evaluate runs
Then it returns EVAL-E006

Given rules `TREE` and `tree`
When evaluate runs
Then each reference resolves to the exactly matching group
```

## Test Plan

| Requirement | Test |
| --- | --- |
| EVAL-R001 | `test/conformance/evaluator/determinism.test.ts` — `[EVAL-R001] ...` |
| EVAL-R002 | `test/conformance/evaluator/selectors.test.ts` — `[EVAL-R002] ...` |
| EVAL-R003 | `test/conformance/evaluator/traversal.test.ts` — `[EVAL-R003] ...` |
| EVAL-R004 | `test/conformance/evaluator/rng.test.ts` — `[EVAL-R004] ...` |
| EVAL-R005 | `test/conformance/evaluator/limits.test.ts` — `[EVAL-R005] ...` |
| EVAL-R006 | `test/conformance/evaluator/static-v1.test.ts` — `[EVAL-R006] ...` |
| EVAL-R007 | `test/conformance/evaluator/hash.test.ts` — `[EVAL-R007] ...` |
| EVAL-R008 | `test/conformance/evaluator/params.test.ts` — `[EVAL-R008] ...` |
| EVAL-R009 | `test/conformance/evaluator/drawables.test.ts` — `[EVAL-R009] ...`; `test/conformance/isosurfaces/evaluator.test.ts` — `[EVAL-R009] emits isosurface commands with body-transformed frames`; `[EVAL-R009] resolves rule groups and drawables before isosurfaces`; `[EVAL-R009] matches isosurface names exactly and uses the last duplicate` |
| EVAL-R010 | `test/conformance/evaluator/diagnostics.test.ts` — `[EVAL-R010] ...` |
| EVAL-R011 | `test/conformance/evaluator/rule-invocations.test.ts` — `[EVAL-R011] ...` |
| EVAL-R012 | `test/conformance/evaluator/rule-invocations.test.ts` — `[EVAL-R012] ...` |
| EVAL-R013 | `test/conformance/evaluator/repeats.test.ts` — `[EVAL-R013] ...` |
| EVAL-R014 | `test/conformance/evaluator/iterators.test.ts` — `[EVAL-R014] ...` |
| EVAL-R015 | `test/conformance/evaluator/tracks.test.ts` — `[EVAL-R015] ...` |
| EVAL-R016 | `test/conformance/evaluator/linerule.test.ts` — `[EVAL-R016] ...` |
| EVAL-R017 | `test/conformance/evaluator/linerule-path.test.ts` — `[EVAL-R017] ...` |

## Parity Notes

- The legacy RNG is a global `$alea` instance; the evaluator injects and resets
  it, which is an intentional architectural divergence.
- `weight` here means weighted-random selection by normalized rule weights
  (`EVAL-R007` names zero total weight). The legacy `weight` selector instead
  reads a frame weight channel. The v2 mapping is recorded as an intentional
  divergence; legacy `u`/`v`/`H`/`L` selection can be reintroduced additively.
- `sequential` ignores rule weights and uses a plain declaration-order cursor;
  legacy advanced using cumulative weights. `wrapmode` behavior is preserved.
- The legacy `depth` selector compares the current depth against rule `weight`
  values; v2 keeps that comparison but states it explicitly.
- The evaluator owns frame-stack execution so `GEO` can consume resolved
  `vertex`/`segment` frames; `spec/0050` must reflect that boundary when it is
  implemented.
- Hash counters reset per `evaluate` call rather than persisting globally as in
  legacy; this is required by `EVAL-R001` and is an intentional divergence.

## Open Questions

- Whether hash lookup counters should reset between separate evaluations
  (currently yes, for `EVAL-R001` determinism) or persist (legacy global state).
- Whether `hashsize` should override the fixed 256-bucket table in a later
  version; v1 keeps the legacy 256 buckets for parity.
- Rule-cache semantics across repeated evaluations with the same scene (not in
  v1).

### Surface material authoring and transport

SPEC-0200 defines scoped inherited material patches, absolute assignments and
first-sample resolution at geometry generation. MATERIAL does not alter RGBA,
weights, RNG, transform arithmetic, camera or LIGHT emission. Material authoring
in reachable track/profile definitions is explicitly rejected.

## Changelog

- 2026-12-30 — Align parameter types with the approved live quaternion extension in SPEC-1060.

- 2026-12-29 — Cross-reference SPEC-1320 named spatial invocations.

- 2026-12-23 — SPEC-1030. Resample by distance before iterator composition and suppress repeated closing placements.

- 2026-12-23 — SPEC-1020. Scope timed attachments to sampled invocations and wrap explicitly cyclic tracks.

- 2026-12-22 — SPEC-1010. Sample BEZIERTO in profile evaluation before standard sweep construction.

- 2026-12-18 — Support component selection on iterator operands under SPEC-0910.

- 2026-12-17 — Extend track composition with distance constraints under SPEC-0890.

- 2026-12-17 — Extend track composition with inverse clauses under SPEC-0880.

- 2026-11-28 — Recorded SPEC-0200 material authoring/storage integration; shading
  remains a separate delivery. Existing material-free semantics are preserved.

- 2026-11-22 — Extend with native BALL under SPEC-0210, preserving existing
  non-BALL layouts/behavior and raster/STL fallback compatibility.

- 2026-11-18 — Corrected local translation/track composition to apply caller
  scale and adopted minsize invocation pruning under SPEC-0150. Existing IDs
  and hard resource guard obligations remain unchanged.

- 2026-11-17 — Verified after implementing the `SPEC-0126` multiple line-profile amendments.

- 2026-11-17 — Defined syntactic startshape reachability for path-id activation and scoped profile resolution to geometry-emitted segments.

- 2026-11-16 — Moved to `In review` and generalized `EVAL-R017` path-id
  activation to explicit profile selectors (`SPEC-0126`).

- 2026-11-15 — Added independent line-profile pass (`EVAL-R016`) and
  linerule-only path ids (`EVAL-R017`). Verified with tagged evaluator profile
  and path tests; `npm run check` is green.

- 2026-11-15 — Recorded `ADR-0010`: selector state is pass-local, `sequential`
  is order-dependent within a pass, and auxiliary passes must not share
  selector/RNG/hash/traversal state. No requirement meaning changed; track
  collection remains part of the geometry pass for now.
- 2026-11-15 — Added repeat expansion (`EVAL-R013`), iterator clauses
  (`EVAL-R014`), and keyframe track collection/sampling (`EVAL-R015`).
  `EVAL-R006` now uses `t` for attached tracks while leaving static scenes
  time-independent. Added `EVAL-E011` for repeat-count overflow. Verified with
  tagged repeat, iterator, and track suites; `npm run check` is green.

- 2026-11-15 — Clarified `EVAL-R008`: parameter metadata/defaults/presets are
  bound during lowering (`SPEC-0025`, `IR-R020`); the evaluator's `params`
  option itself does not change output. No requirement meaning changed.
- 2026-11-15 — Verified: `EVAL-R011`/`EVAL-R012` rule-reference scheduling,
  case-sensitive resolution, recursive depth-selector expansion, and
  unknown-reference `EVAL-E006` are covered by
  `test/conformance/evaluator/rule-invocations.test.ts`; `npm run check`
  passes.
- 2026-11-15 — Added `EVAL-R011`/`EVAL-R012` for shape rule references:
  scheduling with the invoking frame at `depth + 1`, limit/traversal parity with
  the startshape invocation, and deterministic case-sensitive resolution.
  Approved under ADR-0009 after self-review; status returns to `Verified` once
  the tagged evaluator tests pass.
- 2026-11-15 — Amended `EVAL-R009`/IR mapping so commands naming a defined
  isosurface emit `{ kind: 'isosurface', name, frame }` (body transforms
  applied, frame unchanged, `isoValue = 0`). Required by `SPEC-0080`/`GEO-R009`.
- 2026-11-15 — Addressed spec review: defined one exact/case-sensitive name
  resolution order (rule group, isosurface definition, built-in drawable),
  documented duplicate-definition and `EVAL-E006` behavior, and clarified that
  the emitted `name` is the source spelling.
- 2026-11-15 — Segments now carry `command` (the originating drawable) so
  `SPEC-0050` can distinguish `BLENDTO` from straight segments. This is additive
  within `irVersion` 1; `EVAL-R009` coverage and `npm run check` remain green.
- 2026-11-15 — Verified: independent conformance review found no remaining
  high-severity blockers; `npm run check` passes with 119 tests, and all
  `EVAL-R001`–`EVAL-R010` requirements are covered by tagged tests.
- 2026-11-15 — Verification fixes round 3: accept structurally valid class-based
  `Rng`/options objects (only `SceneDef` values require plain objects per IR).
- 2026-11-15 — Verification fixes round 2: made DFS iterative so the documented
  default depth limit is reached as `EVAL-E003`, and validated option/scene
  fields (`seed`, `t`, `rng`, `params`, `limits`, `startshape`) as `EVAL-E008`
  instead of accepting or silently defaulting invalid values.
- 2026-11-15 — Verification fixes: added `EVAL-E008` for structural input
  failures, clarified autohash pre-visit counts, case-sensitive rule-group
  matching, body-transform handling per command, unknown transform keys, and the
  per-call hash reset divergence.
- 2026-11-15 — Implemented: `src/evaluator/` with tagged tests for `EVAL-R001`–`EVAL-R010`; `npm run check` passes. Selection, traversal, frame transforms, drawable commands, hash state, limits, and typed diagnostics are exercised end-to-end from `SceneDef`.
- 2026-11-15 — Approved (ADR-0009 self-review): fixed selector algorithms,
  traversal/command ordering, frame transform semantics, drawable execution,
  typed-result API, error codes `EVAL-E005`–`EVAL-E007`, and per-call state
  resets so `EVAL-R001` is testable. Resolved defaults and parity divergences.
- 2026-11-15 — Encoded ADR-0005: static `t=0` v1, legacy hash constants,
  `EVAL-E004` for zero weight, params-as-opaque-map.
- 2026-11-15 — Created.

## Two rail profile evaluation

Approved [SPEC-0330](0330-two-rail-profiles.md) adds scoped RAILWARP and
UVRECT commands, metadata and planar profile deformation. Existing GLYPHS,
contour and additive attribute behavior outside that scope remains unchanged.

Changelog: 2026-11-30 — Approved additive SPEC-0330 integration under ADR-0009.

## Additive endpoint amendment

Approved SPEC0340 EVAL-R025 overrides ALINETO segment endpoint semantics above.
Local turtle advancement remains unchanged; geometry endpoints accumulate across
iterator invocations with NEWLINE/RESET/MOVETO controls.

Changelog: 2026-11-30 — Approved additive endpoint correction under ADR-0009.

## Explicit continuation amendment

Approved SPEC0350 adds optional continuation:boolean on Command/Repeat metadata
and backslash prefix syntax. It overrides unconditional call isolation only by
explicit adoption of preceding exit state; BFS chains execute locally in DFS.

Changelog: 2026-11-30 — Approved additive continuation contract under ADR-0009.

## Rule animation mode foundation

SPEC0550 adds optional rigid/dynamic rule metadata and a rigid root default.
Dynamic geometry owners preserve animated-profile CPU deformation. Untagged or
explicit rigid owners consuming known varying profiles return ANIM-E003;
profile-only tagging is insufficient. Other conservative eligibility fallbacks
remain. This supersedes unconditional unannotated profile-deformation acceptance.

- 2026-12-04 — SPEC0550 approved foundation: rule-header mode after fps,
  optional animationMode in AST/IR, inherited dynamic/explicit rigid reset,
  whole-scene CPU routing and animated-profile consumer diagnostics. Existing
  API signatures/IR version unchanged; broader rigid mesh retention deferred.

- 2026-12-04 — SPEC0570 approved direction supersedes raw quaternion LERP:
  unit orientations, independent scale, SLERP, shared1e-12 validity threshold
  and normalization-on-consumption; schema and existing retention scope unchanged.


### OBJ/STL mesh assets — SPEC0760

SPEC0760 extends the approved contract with literal MESH("name") placements and
serializable mesh frame/reference commands, bounded copied MeshData resources via
ModelerOptions.meshes/GeometryOptions.meshes, and root mesh parser/snapshot/types.
Mesh scenes use reference evaluation rather than retained plans. Geometry inherits
existing transforms/bones/colors/materials and renderer capability rules. Scene
resources add kind mesh with explicit obj/stl format; loadScene optionally returns
meshes and eagerly validates declared meshes. Assets supports explicit mesh imports,
previews, usage/copied references and portable saves. Old unmeshed records/behavior
remain unchanged. See0760 for bounds, diagnostics and precise import semantics.

- 2026-12-05 — SPEC0760 companion amendment precedes mesh implementation; no legacy
  changes or unrelated library/renderer API expansion.
