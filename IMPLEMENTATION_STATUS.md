# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Iteration: 2 (geometry milestone)
- Objective: continue the spec-driven rebuild in `modeler-v2`
- Status: TASK_PROGRESS
- Requirements completed this iteration: `GEO-R001`–`GEO-R008` (SPEC-0050 now
  **Verified**); additive enabling changes to `IR`/`EVAL` (`segment.command`,
  `Frame.bone`).

### Completed

- `0050-geometry-drawables`: **Verified** — `src/geometry/` consumes resolved
  `vertex`/`segment` commands and emits non-indexed `GeometryBuffers`
  (`positions` 4, `normals` 3, `colors` 4, `weights` 4, `bones` 1 per vertex).
  Implements straight tapered ribbons, `BLENDTO` via `smoothstep` (8 steps),
  Hamilton-quaternion normals/winding, deterministic zero-length skips,
  non-finite/float32-overflow rejection (`GEO-E003`), structural diagnostics
  (`GEO-E001`), unknown-command diagnostics (`GEO-E002`), and bone cap/validation
  (`GEO-E004`). 39 tagged tests in `test/conformance/geometry/`.
- Boundary reconciliation: `spec/0030-ir.md` documents additive
  `segment.command` and `Frame.bone`; `src/ir/validate.ts` validates them;
  `src/evaluator/index.ts` now tags segments with the uppercase drawable name.
  `spec/0040-evaluator.md` records the same; `EVAL-R009` tests cover aliases and
  lowercase tagging.
- Independent `conformance-reviewer` review initially found one MUST-level
  width mismatch plus test gaps; fixes were applied (spec now explicitly
  tapered, extra tests) and the re-review returned **PASS** with only low
  follow-ups. Those follow-ups (blended bone selection, geometry-side lowercase,
  `GEO-E001` boundaries, stale parity note) are also fixed.
- Verification: `npm run check` passes — 163 tests / 52 files, spec-lint OK,
  traceability shows GEO-R001–R008 covered with no orphan tags. Warnings are
  only pre-existing Draft/Deferred specs.
- Evidence: previous milestone commit `191623d`; this iteration is committed
  locally as the handover commit (inspect `git log -1`).

### Next task

- Requirement/spec: review, approve, and implement
  `spec/0060-renderer-webgl2.md` (`RND-R001`–`RND-R009`).
- First step: reconcile `GeometryBuffers` (0050) with the fixed shader contract
  in 0060, decide the headless WebGL2 test strategy (mock GL vs. a real
  `OffscreenCanvas`/headless backend), then write tagged `[RND-RNNN]` tests
  before `src/render/`.
- Acceptance evidence: tagged tests for every `RND-R` requirement, especially
  resource disposal/context loss, 32-bone cap (`RND-E004`), non-indexed draws,
  and default-shader override; `npm run check` green.
- Known cross-cutting gap: there is still **no AST → `SceneDef` lowering**
  (`Program` → IR), so `.mdg` end-to-end use is not possible. This needs an
  approved requirement (candidate `IR-R011` or a new lowering spec) before code.
  Do not silently implement it outside a spec.

### Decisions

- `0050` keeps frame-stack execution in `EVAL` (`EVAL-R009`); geometry consumes
  resolved frames and never re-executes `PUSH`/`POP`/`RESET`/`FRAME`/`MOVETO`.
- `0050` v1 segment geometry is a tapered ribbon (`SEGMENT_WIDTH = 1`,
  half-width per endpoint scale). This is an intentional simplification of
  legacy line-rule extrusion; recorded in Parity Notes.
- `0050` `BLENDTO` uses `smoothstep(t) = t²(3−2t)` over `BLEND_STEPS = 8`;
  colour/weight/scale are eased, positions stay on the segment. Blended bones use
  `A.bone` for `e < 0.5`, otherwise `B.bone` (ties to B).
- `0050` rejects non-finite frame scalars and float32 overflow (`GEO-E003`), not
  just positions/normals, to guarantee finite buffers. Case-insensitive
  `segment.command` is accepted; unknown values are `GEO-E002`.
- `0030` `segment.command` / `Frame.bone` are additive within `irVersion` 1 (no
  version bump); omitted means straight segment / bone `0`.

### Open questions / blockers

- **No AST → `SceneDef` lowering.** Blocks `.mdg` end-to-end; needs an approved
  spec/requirement (not started).
- `0025` parameters/presets/modules remains `Draft`; grammar additions pending.
- `0060`, `0080`, `0090`, `0100` remain `Draft` and unimplemented.
- Legacy corpus is not a target; `modeler/` stays read-only.

### Repo state

- Branch: `main`
- Last commit: previous milestone `191623d`; this iteration's geometry/handover
  commit is `HEAD` (`git log -1`).
- Verification: `npm run check` passes (163 tests, 52 files); traceability
  regenerated; no worktree changes expected after committing.
- Files added: `src/geometry/{index,math,types}.ts`,
  `test/conformance/geometry/*`, `test/conformance/ir/additive-fields.test.ts`.

### Cautions

- Do not reintroduce a text preprocessor or `$param` substitution.
- Do not move frame-stack execution into geometry; `0050`/`0040` fix that
  boundary.
- Do not regress `0010`, `0015`, `0030`, `0040`, or `0050`; all are Verified.
- Do not edit `modeler/`, `PROMPT.md`, `agent-loop.sh`, `opencode.json`, or
  `.agent-loop-logs/**`.
- Do not weaken tests, traceability, or acceptance criteria. Commit locally;
  never push or rewrite history.
