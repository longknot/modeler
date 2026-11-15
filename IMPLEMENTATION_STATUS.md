# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Iteration: 4 (export milestone)
- Objective: continue the spec-driven rebuild in `modeler-v2`
- Status: TASK_PROGRESS
- Requirements completed this iteration: `EXP-R001`–`EXP-R007`
  (`spec/0090-export.md` now **Verified**) and `RND-R010`
  (`spec/0060-renderer-webgl2.md` remains **Verified**).

### Completed

- `0090-export`: **Verified** — `src/export/` provides binary STL
  (`src/export/stl.ts`: fixed 80-byte header, LE `uint32` count, 50-byte facets,
  winding normals, zero normal for degenerate triangles, non-finite rejection in
  all vec4 components, empty mesh, coded `ExportError`s). `src/export/png.ts`
  validates dimensions/pixels, prefers OffscreenCanvas then DOM 2D canvas, then
  a dependency-free stored-deflate PNG encoder; it returns a `Blob`.
- `src/render/` adds `RND-R010` `capturePixels(width, height)`: deep snapshots the
  last `render(frame)` frame, renders into a requested-size offscreen
  framebuffer, reads RGBA, flips rows top-down, restores the prior framebuffer
  binding/viewport, deletes resources, and reports `RND-E005` on failure.
- Independent `conformance-reviewer` returned **PASS** after two fix rounds.
  Fixes: PNG CRC/IHDR validation and forced encoding-failure test; offscreen
  size/attachment/draw-binding assertions; deep frame snapshot + mutation tests;
  safe dimension/allocation handling; PNG 31-bit dimension cap; missing
  edge-case tests; legacy parity divergences documented.
- Verification: `npm run check` passes — **243 tests / 69 files**, spec-lint OK
  (13 specs, 100 requirement ids), traceability clean for all Verified areas with
  no orphan tags. Warnings are only pre-existing Draft/Deferred specs.
- Evidence: previous milestone `fc30c2f`; this iteration is committed locally as
  the handover commit (`git log -1`).

### Next task

- Recommended first task: author, review, approve, and implement the missing
  **AST `Program` → IR `SceneDef` lowering**. Without it, `.mdg` source cannot
  flow into the evaluator, renderer, or export, so `0100`'s `compile`/export
  surface would be hollow.
- First step: use the `language-grammar`, `evaluator-and-ir`, and
  `legacy-analyst` skills to extract legacy lowering (rules, selectors,
  transforms, settings, source spans), scaffold a new spec (proposed
  `spec/0035-scene-lowering.md`, `IR` area), run `spec-reviewer`, then approve
  under ADR-0009 with a recorded rationale. Add tagged `[IR-R0xx]` tests first.
- After lowering: review/approve/implement `spec/0100-public-api.md`
  (`API-R001`–`API-R011`). `0100` is still Draft; only `VERSION` exists.
- Acceptance evidence: `parseProgram(.mdg)` output lowers to a validated
  `SceneDef`; lowering is deterministic and preserves source spans; `npm run
  check` green; no orphan tags.

### Decisions

- `0090` STL uses the legacy 80-byte header text for parity, but computes normals
  from winding (legacy negates stored normals). Legacy PNG uses `RGBA4`, leaks a
  depth renderbuffer, and returns a data URL; v2 uses `RGBA8`, restores state,
  deletes both resources, and returns a `Blob`. All divergences are recorded in
  `0090` Parity Notes.
- `0090` defines `GeometryBuffers.positions` as vec4, so a triangle is 12 floats
  (`positions.length / 12`), not 9.
- PNG dimensions are limited to `[1, 0x7FFFFFFF]` (PNG four-byte unsigned IHDR
  fields capped at `2^31 − 1`). Encoding falls back to a built-in PNG encoder so
  Node/worker tests exercise real PNG output.
- `0060` `capturePixels` deep-snapshots the rendered frame so later caller
  mutation cannot change a capture. Fake-GL capture tests are the CI evidence;
  real-GPU/browser integration remains out of CI (documented in `0060`).
- `0090` tests: 28 tagged export tests plus 11 `RND-R010` capture tests.

### Open questions / blockers

- **No AST → `SceneDef` lowering.** Blocks `.mdg` end-to-end; needs the approved
  spec above before code. Do not implement it silently.
- `0025` parameters/presets/modules remains `Draft`; `0080` isosurfaces and
  `0100` public API remain `Draft`/unimplemented. `0070` animation is `Deferred`.
- No browser/WebGL2 runtime is installed here (`chromium` absent), so real shader
  compilation/GPU output and browser PNG encoders cannot be validated.
- Legacy corpus is not a target; `modeler/` stays read-only.

### Repo state

- Branch: `main`
- Previous milestone: `fc30c2f`; this iteration's export/handover commit is
  `HEAD` (`git log -1`).
- Verification: `npm run check` passes (243 tests, 69 files); traceability
  regenerated with EXP/RND requirements Verified.
- Files added: `src/export/{index,types,stl,png}.ts`,
  `test/conformance/export/*` (7 test files + helper),
  `test/conformance/render/capture.test.ts`; modified `src/render/{index,types}.ts`
  and `test/conformance/render/{helpers,backend-interface}.test.ts`.
- Worktree should be clean after committing the handover.

### Cautions

- Do not reintroduce a text preprocessor or `$param` substitution.
- Do not bypass coded errors: export failures must remain `ExportError`
  (`EXP-E001`–`EXP-E004`); capture failures are `RND-E005`.
- Do not regress `0010`, `0015`, `0030`, `0040`, `0050`, `0060`, or `0090`; all
  are Verified.
- Do not edit `modeler/`, `PROMPT.md`, `agent-loop.sh`, `opencode.json`, or
  `.agent-loop-logs/**`.
- Do not weaken tests, traceability, or acceptance criteria. Commit locally;
  never push or rewrite history.
