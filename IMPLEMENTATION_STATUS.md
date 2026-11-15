# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Iteration: 9 (`LOOP_ITERATION=9`)
- Objective: P0 #2 — real WebGL2 render/PNG blank; plus `0080` evidence
  hardening.
- Requirement IDs/status: `RND-R007` (alpha contract clarified; `SPEC-0060`
  stays `Verified`). `ISO-R002`/`ISO-R005`/`ISO-R006` gained evidence;
  `SPEC-0080` remains `Implemented` pending the zero-area/boundary evidence
  question.

### Completed

- P0 #2 fixed (commit `1850b18`):
  - Root cause: default fragment shader wrote `vColor.a`; unscaled root frames
    have `color.a = 0`, so geometry was fully transparent (alpha-0 coverage) and
    PNG/canvas looked black.
  - `src/render/shaders.ts` now writes legacy coverage alpha
    `clamp(1.0 + vColor.a, 0.0, 1.0)`; `SPEC-0060` `RND-R007` documents this
    contract (acceptance criterion + parity note + changelog).
  - Added tagged test `[RND-R007] default fragment shader keeps legacy opaque
    coverage alpha` in `test/conformance/render/shaders.test.ts`.
  - Added `scripts/browser-smoke.ts` and `npm run test:browser`: serves the
    built dist, renders `shapes.mdg` and `sphere.mdg` in headless
    Chromium/SwiftShader, and asserts both the default framebuffer and
    `exportPNG` are non-black and opaque. It skips explicitly when no Chromium
    is available. Observed: shapes direct rgb=50246 / png rgb=1710; sphere direct
    rgb=60494 / png rgb=2056; PASS.
- `0080` evidence hardening (commit `7ac98de`):
  - Added `[ISO-R005]` non-finite-gradient `ISO-E004`, `[ISO-R006]`
    inside-to-outside orientation, `[ISO-R002]` superseded-property,
    malformed-definition-shape, expression-default, and `.mdg` unknown-function
    `EXPR-E002` tests; updated the `0080` Test Plan/changelog.
  - Independent follow-up review confirmed the new tests. The only remaining
    concern is the `ISO-R006` zero-area/boundary clause; analysis (recorded in
    the spec changelog) says a distinct-identity zero-area triangle cannot arise
    from a valid tetrahedron, so the clause is vacuous rather than contradicted.
- Verification: `npm run check` green — 374 tests / 96 files, build, spec-lint
  (14 specs / 122 requirements), traceability 122 requirements / 102 covered.
  `npm run test:browser` PASS. Worktree clean.

### Next task

P1 #3 — `spec/0025-parameters-and-modules.md` (currently `Draft`).

1. Read the spec and ADR-0008; run `/spec-review` (`spec-reviewer` agent) and
   resolve the open questions needed for approval: final `param`/`preset`
   syntax vs `@` spelling, how bound values flow through the public API
   (`compile` options vs `setParams`), module namespace/duplicate rules, and
   sidecar presets.
2. Amend `spec/0010` grammar and `spec/0100` API before approval; record
   decisions in the `0025` Changelog and approve under ADR-0009 if justified.
3. Only then implement with tagged `PARAM-R001`–`R005` / `MOD-R001`–`R004`
   tests.
Acceptance evidence: approved `0025`, amended `0010`/`0100`, tagged tests, and
`npm run check` green.

Then: `0110` camera/orbit (needs the `0100` camera amendment; branch
`spec/0110-camera` is unmerged), `0070` animation, parity harness, editor
wrapper app.

### Decisions

- Default fragment shader keeps legacy coverage alpha `1.0 + color.a`; this is
  parity, not a v1 divergence (`SPEC-0060` `RND-R007`).
- `npm run test:browser` is an explicit, optional integration check outside
  `npm run check` (the spec says real-GPU integration is not CI); it skips with
  a visible marker when no browser exists.
- Do not weaken `ISO-R006`'s zero-area/boundary clause to force `Verified`;
  record the vacuity argument and revisit with a focused test or spec
  clarification.
- Local commits only; never push or rewrite history.

### Open questions / blockers

- `SPEC-0080` remains `Implemented`: the `ISO-R006` zero-area/boundary clause
  has no direct emission test. Decide next iteration whether to add a
  focused test (possibly by making the emission path unit-testable) or clarify
  in-spec that valid tetrahedra make the clause vacuous.
- Real WebGL2 was verified with headless Chromium/SwiftShader, not a physical
  GPU.
- `0025` is `Draft` with unresolved syntax/API questions.
- `0070` is `Deferred`; `0110` is unmerged and needs the `0100` amendment.
- Work is local only; no remote/CI push.

### Repo state

- Branch: `main`
- Last commit: `7ac98de` (`Strengthen isosurface conformance evidence`)
- Verification: `npm run check` green (374 tests / 96 files; 122 requirements,
  102 covered); `npm run test:browser` PASS (headless Chromium/SwiftShader).
- Worktree: clean

### Cautions

- Do not redo the shader-alpha fix or the isosurface evidence tests.
- Do not reintroduce a text preprocessor.
- Do not re-add duplicate-rule rejection; rule groups require duplicates.
- Verify claims before acting; update this Handover before `TASK_PROGRESS`.
- P0 blockers are done; P1 spec work must precede `0025` code.
