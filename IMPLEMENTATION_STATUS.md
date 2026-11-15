# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Iteration: 5 (AST-to-IR lowering milestone)
- Objective: continue the spec-driven rebuild in `modeler-v2`
- Status: TASK_PROGRESS
- Requirements completed this iteration: `IR-R011`–`IR-R019`
  (`spec/0035-scene-lowering.md`, now **Verified**). No runtime requirement
  changes elsewhere; `0010`/`0030`/`0080` received documentation/boundary
  clarifications only.

### Completed

- **New `0035-scene-lowering` spec — Approved under ADR-0009 and Verified.**
  Independent `spec-reviewer` initially blocked on missing IR `kind`
  discriminants, transform-unit wording, settings override semantics, the
  isosurface-resolution error boundary, source-ref bounds, and the hand-built-AST
  contract. All were resolved; the reviewer returned PASS.
- **Implementation:** `src/language/lower.ts` exports
  `lowerProgram(program, source, options?)`.
  - Emits `Document { irVersion: 1, scene }` with rules, selectors, settings,
    one source entry `{id:0, uri, length, hash}`, uniforms, and isosurfaces.
  - Copies parser-canonical radians and explicit unit suffixes unchanged (no
    double conversion, no alias normalization).
  - Applies directive defaults and last-wins overrides; 3-number background
    gains alpha `1`. `angle` identifiers are copied verbatim; finite
    non-positive `cellsize` is `IR-E002`.
  - Copies nested shapes/commands/transforms and isosurface expression trees
    (all fields except `span`).
  - Attaches `SourceRef`s from AST spans; runs `validateDocument` before
    returning. Never throws for any TypeScript-valid `Program`.
- **Spec alignment:** `0030` interface snippet now shows the `kind`
  discriminants and the `Selector`/`Shape`/`CommandInvocation`/`AxisRange`/
  `FunctionProperty`/`IrExpression` shapes the validator already enforced;
  `IR-R007` mentions shapes. `0010`/`0080` now scope non-positive isosurface
  resolution to `IR-E002` during lowering/validation and `ISO-E003` to direct
  `ScalarField`/marching-cubes input.
- **Tests:** `test/conformance/ir/lowering.test.ts` — 18 tagged tests covering
  all nine requirements, determinism/non-mutation, duplicate rules (hand-built
  AST), defaults/overrides, `angle d` verbatim, non-positive `cellsize`,
  transform radians/units, nested commands, indexed/plain uniforms, isosurface
  expressions without spans, source table/refs/defaults/bounds, `IR-E002`/
  `IR-E003`/`IR-E005` error paths, and the `lang-directives.mdg` fixture
  end-to-end.
- Verification: `npm run check` passes — **261 tests / 70 files**, spec-lint OK
  (14 specs, 109 requirement ids), traceability clean for Verified areas.
  Independent `conformance-reviewer` returned PASS after one fix round
  (cellsize positivity).

### Next task

- Implement `spec/0100-public-api.md` (`API-R001`–`API-R011`). It is still
  `Draft` and only `VERSION` exists in `src/index.ts`. This is now the highest
  priority because `.mdg` can reach `SceneDef` and the evaluator/geometry/
  renderer/export pieces exist behind it.
- First step: load `spec-driven-development`/`spec-authoring`; re-read `0100`
  and decide its open questions (especially deferred playback behavior and
  whether `ModelerOptions` should accept an injected `RenderBackend` — the
  renderer already exports that interface and `API-R010` references backend
  injection). Amend `0100` if a backend option is needed for Node tests, run
  `spec-reviewer`, then approve under ADR-0009 with a recorded rationale.
- Acceptance evidence: tagged `[API-R0xx]` tests; `createModeler` lifecycle,
  `compile` via `parse` + `lowerProgram`, empty v1 params, `dispose` idempotence,
  import safety, export wiring; `npm run check` green; no orphan tags.

### Decisions

- `0035` copies the parser's canonical-radian transform `value` and explicit
  `unit`; lowering never reapplies `angleMode`. `angleMode` is the last `angle`
  directive (verbatim, default `degrees`).
- A finite non-positive `cellsize` is rejected by lowering as `IR-E002`; a
  non-finite value is left to IR validation (`IR-E003`). `ISO-E003` is scoped to
  direct scalar-field/marching-cubes input.
- `background` with three numbers lowers to `Vec4` with alpha `1`; four numbers
  are copied unchanged.
- Source provenance is one `sources[0]` entry with `id: 0`, `uri`/`hash` default
  `null`, and refs derived from AST spans. `paramValues` is never synthesized.
- `0030`/`0010`/`0080` changes are documentation/boundary clarifications only;
  `irVersion` remains `1` and no runtime behavior changed.

### Open questions / blockers

- `0100` public API remains `Draft`/unimplemented; `0080` isosurfaces and `0025`
  parameters/modules remain `Draft`. `0070` animation is `Deferred`.
- 0100 question to resolve before approval: playback methods while `ANIM` is
  deferred (`API-E003` vs no-op) and whether to add an injected-backend option
  for headless tests.
- No browser/WebGL2 runtime is installed here (`chromium` absent), so real
  shader compilation/GPU output and browser PNG encoders cannot be validated.
- Legacy corpus is not a target; `modeler/` stays read-only.

### Repo state

- Branch: `main`
- Last commit before this iteration: `b8fa16b` (export milestone).
- This iteration's lowering commit is `HEAD` (`git log -1`) and includes the
  spec, implementation, tests, spec clarifications, regenerated
  `spec/TRACEABILITY.md`, and this handover.
- Verification: `npm run check` passes (261 tests, 70 files).
- Worktree should be clean after committing the handover.

### Cautions

- Do not implement `0100` before approving it; the spec is still `Draft`.
- Do not reintroduce a text preprocessor or `$param` substitution.
- Do not double-convert rotation values in lowering; the parser already outputs
  canonical radians with the explicit unit suffix.
- Do not bypass coded errors: lowering diagnostics are `IR-E002`/`IR-E003`/
  `IR-E005`; export uses `EXP-E001`–`EXP-E004`; capture uses `RND-E005`.
- Do not regress `0010`, `0015`, `0030`, `0035`, `0040`, `0050`, `0060`, or
  `0090`; all are Verified.
- Do not edit `modeler/`, `PROMPT.md`, `agent-loop.sh`, `opencode.json`, or
  `.agent-loop-logs/**`.
- Do not weaken tests, traceability, or acceptance criteria. Commit locally;
  never push or rewrite history.
