# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Iteration: 3 (renderer milestone)
- Objective: continue the spec-driven rebuild in `modeler-v2`
- Status: TASK_PROGRESS
- Requirements completed this iteration: `RND-R001`–`RND-R009`
  (`spec/0060-renderer-webgl2.md` now **Verified**).

### Completed

- `0060-renderer-webgl2`: **Verified** — `src/render/` provides the WebGL2
  backend: single `webgl2` context request, coded `RND-E001`–`RND-E004` errors,
  default shaders + host override with contract location validation, five
  non-indexed attribute buffers in a VAO, uint16 integer bone attributes,
  contiguous `mat4[32]` bone uniforms, up to four lights, idempotent
  device-pixel-ratio resize, context-loss/restore with state + geometry
  re-upload, and idempotent disposal. 41 tagged tests in
  `test/conformance/render/`.
- Spec was reviewed twice by the independent `conformance-reviewer`. The first
  review found two blocking gaps (partial construction-buffer leak and missing
  context-restore GL state) plus test-strength gaps; all blocking findings were
  fixed, tests were strengthened, and the re-review returned **PASS**.
- Verification: `npm run check` passes — 204 tests / 61 files, spec-lint OK,
  traceability shows `RND-R001`–`RND-R009` Verified with no orphan tags.
  Warnings are only pre-existing Draft/Deferred specs.
- Evidence: previous milestone commit `1ea90d6`; this iteration is committed
  locally as the handover commit (inspect `git log -1`).

### Next task

- Requirement/spec: review, approve, and implement `spec/0090-export.md`
  (`EXP-R001`–`EXP-R006`).
- First step: start with the self-contained STL subset (`EXP-R001`, `EXP-R002`,
  `EXP-R004`, `EXP-R005`) and decide the PNG encoder strategy before coding
  `EXP-R003`/`EXP-R006` (OffscreenCanvas/2D-canvas fallback vs. a pure PNG
  encoder compatible with Node tests). Write tagged `[EXP-RNNN]` tests first.
- Acceptance evidence: binary STL byte layout/count, winding-derived normalized
  normals, `EXP-E001` non-finite rejection, empty-mesh validity, and a real
  valid PNG header at the requested size; `npm run check` green.
- Known cross-cutting gap: there is still **no AST → `SceneDef` lowering**
  (`Program` → IR), so `.mdg` end-to-end use is not possible. This needs an
  approved requirement (candidate `IR-R011` or a new lowering spec) before code.
  Do not silently implement it outside a spec.

### Decisions

- `0060` uses `WebGL2BackendOptions.shaders` at the backend layer; the public
  API will forward `ModelerOptions.shaders` when `spec/0100` lands.
- `0060` fixed contract: attributes `aPosition`/`aNormal`/`aWeight`/`aColor`/
  `aBone`; uniforms `uPMatrix`, `uBoneMatrix[32]`, `uCameraPos`,
  `uLightPosition[4]`, `uLightColor[4]`, `uLightCount`.
- `0060` renderer tests use a deterministic fake `WebGL2RenderingContext`
  (creation/deletion accounting, context-loss events, uniform/draw records).
  Real-GPU integration is not in CI; this limitation is documented in the spec
  Test Plan.
- `0060` zero-vertex renders are fully inert (no clear/bind/uniform/draw).
  Lights beyond `MAX_LIGHTS = 4` are ignored. `RND-E003` also covers GL
  resource-creation failures, not just missing contract locations.
- `0060` reuses `BONE_CAP` from `src/geometry/` to avoid cap drift between
  geometry and renderer.

### Open questions / blockers

- **No AST → `SceneDef` lowering.** Blocks `.mdg` end-to-end; needs an approved
  spec/requirement (not started).
- `0025` parameters/presets/modules remains `Draft`; grammar additions pending.
- `0080`, `0090`, `0100` remain `Draft` and unimplemented.
- No browser/WebGL2 runtime is installed in this environment (`chromium` is
  absent), so real shader compilation/GPU output cannot be validated here.
- Legacy corpus is not a target; `modeler/` stays read-only.

### Repo state

- Branch: `main`
- Last commit: previous milestone `1ea90d6`; this iteration's renderer/handover
  commit is `HEAD` (`git log -1`).
- Verification: `npm run check` passes (204 tests, 61 files); traceability
  regenerated with RND requirements Verified.
- Files added: `src/render/{index,shaders,types}.ts`,
  `test/conformance/render/*` (9 test files + helper).
- Worktree should be clean after committing the handover.

### Cautions

- Do not reintroduce a text preprocessor or `$param` substitution.
- Do not bypass the shader contract when adding host overrides; missing
  attributes/uniforms are `RND-E003`.
- Do not regress `0010`, `0015`, `0030`, `0040`, `0050`, or `0060`; all are
  Verified.
- Do not edit `modeler/`, `PROMPT.md`, `agent-loop.sh`, `opencode.json`, or
  `.agent-loop-logs/**`.
- Do not weaken tests, traceability, or acceptance criteria. Commit locally;
  never push or rewrite history.
