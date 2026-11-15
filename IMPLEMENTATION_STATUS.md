# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Iteration: 6 (public API milestone)
- Objective: continue the spec-driven rebuild in `modeler-v2`
- Status: TASK_PROGRESS
- Requirements completed this iteration: `API-R001`–`API-R016`
  (`spec/0100-public-api.md`, now **Verified**). `API-R012`–`API-R016` are new
  requirements added during this iteration.

### Completed

- **`0100-public-api` Approved under ADR-0009 and Verified.** Three independent
  `spec-reviewer` rounds: the first blocked on the undefined `source` option,
  host/backend sloppiness, error precedence, param domain, async export
  semantics, compile-state contradictions, unspecified RNG, missing packaging
  requirements, lossy diagnostics, frame/sizing gaps, and backend disposal; the
  final verdict was PASS after all were resolved.
- **Implementation:** `src/api/` adds:
  - `types.ts` — `ModelerOptions` (optional `element`, injected `backend`,
    `params`, `shaders`), `ParamValue`/`Params`, `ParamMetadata`, `Diagnostic`,
    `CompileResult`, `ModelerView`.
  - `errors.ts` — `ModelerError` with `API-E001`–`API-E005`.
  - `rng.ts` — mulberry32 with the spec's exact seed/reset behavior.
  - `modeler.ts` — synchronous `createModeler`, canvas/backend validation,
    idempotent `dispose()` that swallows backend disposal errors, synchronous
    `compile` pipeline (`parse` → `lowerProgram` → `evaluate` at `t=0`, seed `0`
    → `buildGeometry`), identity upload/render frame, explicit playback
    `API-E003`, params/preset surface, STL/PNG export with the documented
    sync-throw vs promise-rejection boundary.
  - `src/index.ts` re-exports the API plus `ExportError`/`RenderError` and keeps
    `VERSION`.
- **Packaging:** `package.json` exports exactly `.`, `./language`, `./render`
  (ESM + declarations); Vite builds multi-entry ES plus a secondary UMD root;
  `npm run check` now includes `npm run build`, so stale/missing `dist` is a CI
  failure.
- **Spec alignment:** clarified `API-R010` so `EXP` PNG encoding fallbacks may
  use `OffscreenCanvas`/a 2D canvas during an explicit `exportPNG`, while
  injected-backend construction/rendering stays DOM/WebGL-free.
- **Tests:** 45 tagged API tests under `test/conformance/api/` plus the existing
  `[API-R001]` smoke test. Coverage includes lifecycle, backend injection, DOM
  import safety, typed errors/precedence, param copy isolation, compile
  diagnostics/state transitions/RenderError preservation, mulberry32 known
  vectors, identity frame, STL/PNG layouts, capture/encoding/render failures,
  subpaths, no-editor, and ESM manifests.
- Verification: `npm run check` passes — **306 tests / 85 files**, spec-lint OK
  (14 specs, 114 requirement ids), traceability has no API warnings, and the
  build succeeds. Independent `conformance-reviewer` returned PASS after the
  API-E005 code-inclusion and added-coverage fixes.

### Next task

- Implement `spec/0080-isosurfaces.md` (`ISO-R001`–`ISO-R005`). It is the last
  non-deferred engine feature: `isosurface` definitions parse, lower into
  `SceneDef.settings.isosurfaces`, and validate, but nothing evaluates or
  triangulates them yet (`src/evaluator` only emits vertex/segment commands and
  `src/geometry` ignores the `isosurface` command kind). `0025` parameters/
  modules remains `Draft` but was explicitly deferred by ADR-0005; `0070`
  animation is `Deferred`.
- First step: load `isosurfaces-marchingcubes` + `spec-authoring`; audit `0080`
  against `0010`/`0015`/`0035`/`0040`/`0050` and fill its gaps (exact primitive
  formulas and bounds, the whitelisted function/identifier set and evaluation
  strategy, marching-cubes table/winding/edge interpolation, how isosurfaces
  reach `buildGeometry`, synchronization/worker adapter). Run `spec-reviewer`,
  then approve under ADR-0009 with a recorded rationale.
- Acceptance evidence: tagged `[ISO-R0xx]` tests (primitives, expressions,
  deterministic marching cubes, worker/workerless parity, gradients); decide
  and document whether the evaluator emits `isosurface` commands or geometry
  consumes `SceneDef.settings.isosurfaces`; `npm run check` green; no orphan
  tags.

### Decisions

- Playback methods throw `API-E003` (not no-op) on an active view; they throw
  `API-E001` after disposal. This is the recorded interpretation of ADR-0005/
  ADR-0007.
- The public API uses an injected `RenderBackend` for headless tests and never
  reads `element` when one is supplied. Without a backend, `element` must
  satisfy the renderer's canvas contract or construction is `API-E002`.
- Compilation state: `ok: false` clears compiled state; invalid arguments and
  post-pipeline backend `RenderError`s preserve the previous compiled state.
- The default RNG is exactly mulberry32, reset with seed `0` on every compile.
- `exportPNG` throws `API-E001`/`API-E004` synchronously for disposal/state
  preconditions, then rejects with `ExportError` for dimensions/capture/encoding
  and propagates `RenderError` synchronously while preparing the frame.
- Root re-exports `ExportError`/`RenderError`; public subpaths are only `.`,
  `./language`, and `./render`.

### Open questions / blockers

- `0080` isosurfaces and `0025` parameters/modules remain `Draft`; `0070`
  animation is `Deferred`.
- No browser/WebGL2 runtime is installed here (`chromium` absent), so real
  shader compilation/GPU output and browser PNG encoders cannot be validated;
  Node and fake-GL tests are the available evidence.
- Legacy corpus is not a target; `modeler/` stays read-only.

### Repo state

- Branch: `main`
- Last commit before this iteration: `cf102bb` (lowering milestone).
- This iteration's public-API commit is `HEAD` after committing this handover;
  it includes the spec, `src/api/`, `src/index.ts`, packaging/build config,
  tests, regenerated `spec/TRACEABILITY.md`, and this file.
- Verification: `npm run check` passes (306 tests, 85 files; includes build).
- Worktree should be clean after committing the handover.

### Cautions

- Do not implement `0080` before approving it; the spec is still `Draft` and
  under-specified (primitive formulas, whitelist, marching-cubes table).
- Do not reintroduce a text preprocessor or `$param` substitution.
- Do not double-convert rotation values in lowering; the parser already outputs
  canonical radians with the explicit unit suffix.
- Do not bypass coded errors: lowering diagnostics are `IR-E002`/`IR-E003`/
  `IR-E005`; export uses `EXP-E001`–`EXP-E004`; capture uses `RND-E005`; API
  errors are `API-E001`–`API-E005`.
- Do not regress any Verified spec: `0010`, `0015`, `0030`, `0035`, `0040`,
  `0050`, `0060`, `0090`, `0100`.
- Do not edit `modeler/`, `PROMPT.md`, `agent-loop.sh`, `opencode.json`, or
  `.agent-loop-logs/**`.
- Do not weaken tests, traceability, or acceptance criteria. Commit locally;
  never push or rewrite history.
