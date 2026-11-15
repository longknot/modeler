# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Iteration: 1 (evaluator milestone)
- Objective: continue the spec-driven rebuild in `modeler-v2`
- Status: TASK_PROGRESS
- Requirements completed this iteration: `EVAL-R001`–`EVAL-R010`;
  re-verification fixes for `IR-R001`, `IR-R003`, `IR-R004`, `IR-R007`, `IR-R010`.

### Completed

- `0030-ir`: **Verified** — plain-data enforcement (class instances rejected in
  known positions, `IR-E002`), finite `paramValues` (`IR-E003`), unknown-kind
  rejection, integer `hashsize`/uniform `index` documented, and source-span
  evaluation-neutrality test. Evidence: `test/conformance/ir/`, `npm run check`.
- `0040-evaluator`: **Verified** — `src/evaluator/` implements rule grouping,
  `weight`/`sequential`/`depth`/`hash`/`autohash`, DFS (explicit task stack, no
  host recursion) and BFS ordering, frame/quaternion transforms, drawable
  commands, depth/stack limits, per-call state reset, and typed diagnostics
  `EVAL-E001`–`EVAL-E008`. 39 tagged tests in `test/conformance/evaluator/`.
- Independent conformance review signed off both specs. `npm run check` passes:
  119 tests, traceability clean (warnings only for Draft specs).
- Evidence: commit `191623d`; `git show --stat 191623d`.

### Next task

- Requirement/spec: review and approve `spec/0050-geometry-drawables.md`, then
  implement `GEO-R001`–`GEO-R008` (`src/geometry/`).
- First step: reconcile the evaluator/geometry boundary — `0040` now executes
  PUSH/POP/RESET/FRAME and emits `vertex`/`segment` frames, so `0050` must
  specify how `GEO` consumes resolved frames into non-indexed typed buffers,
  normals/winding, blending easing, and `GEO-E001`–`GEO-E004`.
- Acceptance evidence: tagged `[GEO-RNNN]` tests for every requirement;
  `npm run check` and traceability clean.

### Decisions

- `0040` `weight` = weighted-random selection by normalized rule weights; the
  legacy frame-weight-channel selector is deferred (Parity Notes).
- `0040` selector/hash state and RNG reset per `evaluate` call for determinism;
  legacy global hash state is an intentional divergence.
- Rule-group names are case-sensitive; only drawable command names are
  case-insensitive (`LANG-R011`).
- Structural input failures return `EVAL-E008`; parsers/evaluator never throw for
  user-supplied values.
- `0030` known IR positions require plain objects; options/RNG are structural.

### Open questions / blockers

- There is still **no AST → `SceneDef` lowering** (`Program` → IR). `0040`
  consumes `SceneDef` only; lowering is needed before `.mdg` end-to-end use.
  Candidate: add an `IR-R011` lowering requirement (or a new spec) and tagged
  tests.
- `0025` parameters/modules remains `Draft`; grammar additions needed.
- Legacy corpus is not a target; `modeler/` is read-only.

### Repo state

- Branch: `main`
- Last commit: `191623d` (evaluator + IR hardening); handover commit follows.
- Verification: `npm run check` passes; `npm run traceability` clean (Draft
  warnings only).
- Worktree: handover update only at write time; no other uncommitted changes.

### Cautions

- Do not reintroduce a text preprocessor or `$param` substitution.
- Do not edit `modeler/` or the loop control plane.
- Do not weaken tests, traceability, or acceptance criteria.
- Do not regress `0010`, `0015`, `0030`, or `0040`; they are Verified.
- Commit significant verified changes; never push or rewrite history.
