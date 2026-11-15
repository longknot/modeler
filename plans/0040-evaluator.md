# Plan — SPEC-0040 (Rule Evaluator)

Status: verified. Spec: `0040-evaluator.md` (Verified).

## Scope

Implement `src/evaluator/`: deterministic `SceneDef` expansion for
`(params, seed, t)` into `CommandStream`, including selectors, BFS/DFS
traversal, frame transforms, drawable execution, limits, and typed diagnostics.
No `.mdg` lowering and no geometry buffer building.

## Requirement → task → test

| Requirement | Task | Test |
| --- | --- | --- |
| EVAL-R001 determinism | per-call state reset + injected RNG | `test/conformance/evaluator/determinism.test.ts` |
| EVAL-R002 selectors | weight/sequential/depth/hash/autohash | `test/conformance/evaluator/selectors.test.ts` |
| EVAL-R003 traversal | DFS immediate, BFS FIFO; default DFS | `test/conformance/evaluator/traversal.test.ts` |
| EVAL-R004 injected RNG | `Rng.reset`/`next`, no `Math.random` | `test/conformance/evaluator/rng.test.ts` |
| EVAL-R005 limits | depth and frontier errors with rule name | `test/conformance/evaluator/limits.test.ts` |
| EVAL-R006 static v1 | `t`/`duration` ignored | `test/conformance/evaluator/static-v1.test.ts` |
| EVAL-R007 hash + zero weight | quantized 1e-5 cells, 256 buckets, E004 | `test/conformance/evaluator/hash.test.ts`, `selectors.test.ts` |
| EVAL-R008 opaque params | params accepted, no metadata | `test/conformance/evaluator/params.test.ts` |
| EVAL-R009 drawables | frames, segments, vertices, stack ops | `test/conformance/evaluator/drawables.test.ts` |
| EVAL-R010 typed diagnostics | E001–E007 returned, never thrown | `test/conformance/evaluator/diagnostics.test.ts` |

## Modules

- `src/evaluator/types.ts` — `Rng`, `EvalLimits`, `EvalOptions`,
  `EvalDiagnostic`, `EvalResult`, defaults.
- `src/evaluator/frame.ts` — mutable frame, Hamilton quaternion math,
  transform application.
- `src/evaluator/index.ts` — `evaluate`, rule grouping, selectors, traversal,
  drawable execution, hash table, errors.

## Decisions

- `weight` is weighted-random selection (per `EVAL-R007`); legacy `u`/`v`
  frame-weight selection is an intentional deferral (see spec Parity Notes).
- Frames are copied at rule invocation; transforms inside a body do not leak to
  the caller. The save stack is shared within one evaluation.
- `EvalResult` returns diagnostics as values (errors-as-values convention).
- Hash state and sequential cursors reset per call so `EVAL-R001` holds.

## Definition of Done

- All 10 `EVAL-R` requirements have tagged passing tests.
- `npm run check` passes; traceability has no EVAL warnings.
- Spec status `Implemented` with a changelog entry.
