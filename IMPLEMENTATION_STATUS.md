# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Iteration: 11 (`LOOP_ITERATION=11`)
- Objective: finish and verify P1 `SPEC-0025` (typed parameters/presets and
  semantic modules), including the uncommitted iteration-10 work and its
  conformance gaps.
- Requirement IDs/status: `SPEC-0025` is now `Verified` —
  `PARAM-R001`–`R006`, `MOD-R001`–`R004`, `LANG-R017`, `API-R007`, and
  `API-R017`. `SPEC-0080` remains `Implemented` pending the vacuous
  `ISO-R006` zero-area evidence question. `SPEC-0070` remains `Deferred`.

### Completed

- Recovered and verified the iteration-10 worktree (implementation, spec
  amendments, and tagged tests were uncommitted and the old handover was
  stale).
- Independent conformance review (`conformance-reviewer`) ×2: first pass
  conditional, second pass PASS after fixes.
- Closed the review gaps:
  - `0025` grammar clarification: trailing strings after `import` remain
    `LANG-E009` (directives `LANG-E006`); optional range/items on a following
    line are a new top-level construct (`LANG-E009`); parse-time state such as
    `angle` is module-local (`spec/0025` changelog).
  - Added `[LANG-R017]` next-line range/item tests,
    `[API-R007]` metadata lifecycle/fresh-copy test, and preset recompile
    assertions for `getParamValues`/`getPresets` (`test/conformance/params/api.test.ts`).
  - Marked `SPEC-0025` `Verified` with the review evidence in its Changelog.
- Verification: `npm run check` green — 109 files / 420 tests, spec-lint
  14 specs / 127 requirement IDs, traceability 127 requirements / 116 covered
  (the 11 uncovered are `Deferred`/`Superseded`), build + declarations pass.
- Commit: `c026b60` (`Implement parameters, presets, and modules for SPEC-0025`).

### Next task

P2 #4 — `SPEC-0110` camera/orbit interaction.

1. Read `spec/0110-camera-and-interaction.md` from branch `spec/0110-camera`
   (commit `117438a`; it is not merged into `main`). It is `In review` and
   requires a `spec/0100-public-api.md` camera amendment before approval.
2. Reconcile the camera API surface with `0060`/`0100`, run `/spec-review`,
   resolve open questions, amend `0100`, then approve under ADR-0009 with a
   Changelog entry.
3. Implement TDD with tagged `CAM-*` tests (orbit/zoom/reset and
   `attachOrbitControls` must remain editor-independent), then run
   `npm run check`.
- Acceptance evidence: merged/approved `0110`, amended `0100`, tagged tests,
  `npm run check` green, and handover updated.

Then: close the `0080` `ISO-R006` zero-area/boundary evidence question, parity
harness, and the separate editor wrapper app. `0070` stays deferred.

### Decisions

- `SPEC-0025` approved/verified under ADR-0009 after independent conformance
  review; edge-case clarifications are recorded in its Changelog rather than
  weakening requirements.
- `$name` references are values, never text; no preprocessor is reintroduced
  (ADR-0008).
- Error-code precedence for line-terminated declarations follows `0010` for
  strings (`LANG-E009`) and `LANG-E006` for directives; the declaration
  line-termination rule owns other trailing tokens (`LANG-E014`).
- Local commits only; never push or rewrite history.

### Open questions / blockers

- `0110` exists only on branch `spec/0110-camera` and needs the `0100` camera
  amendment before it can be approved/implemented.
- `SPEC-0080`: the `ISO-R006` zero-area/boundary clause has no direct emission
  test; analysis says valid tetrahedra make it vacuous. Decide whether to add a
  focused unit test or record final spec clarification.
- `0025` residual non-blocking risks: no dedicated tagged test for module-local
  `angle` parsing or trailing directives after `import`/`param`; `ParamDef`/
  `PresetDef` source refs are asserted indirectly.
- Real WebGL2 was verified with headless Chromium/SwiftShader, not a physical
  GPU.

### Repo state

- Branch: `main`
- Last implementation commit: `c026b60`
- Verification: `npm run check` green (109 files / 420 tests; 127 requirements,
  116 covered); build passes.
- Worktree: clean apart from this handover commit.

### Cautions

- Do not redo the `0025` implementation or its conformance tests.
- Do not reintroduce a text preprocessor; `@` directives stay `LANG-E006`.
- Do not re-add duplicate-rule rejection; rule groups require duplicates.
- Do not weaken `ISO-R006`'s zero-area/boundary clause to force `Verified`.
- Verify claims before acting; update this Handover before `TASK_PROGRESS`.
