# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Iteration: recovery checkpoint (post-extension)
- Objective: continue the spec-driven rebuild; P0 end-to-end blockers next
- Status: TASK_PROGRESS

### Completed

- `0080-isosurfaces`: **Implemented** — six analytic primitives, expression
  fields, deterministic watertight extraction (fixed six-tetrahedron
  subdivision), geometry/API integration, and `ISO-R001`–`ISO-R006` tagged
  tests. Independent verification is still pending.
- Previously verified: `0010`, `0015`, `0030`, `0035`, `0040`, `0050`, `0060`,
  `0090`, `0100`. `0020` is superseded; `0000` is approved.
- Checkpoint verification: `npm run check` passes — **354 tests / 94 files**,
  build, spec-lint (14 specs / 116 requirements), traceability (96 covered).
- Camera/orbit spec promoted on branch `spec/0110-camera` (`117438a`); not
  merged. It requires a `0100` camera amendment before approval/implementation.
- P0 drafts live outside this repo: `spec-drafts/PRIORITIES.md`,
  `spec-drafts/0010-rule-invocations-amendment.md`,
  `spec-drafts/renderer-blank-finding.md`.

### Next task

P0, in order:

1. **Rule invocations.** Amend `0010` for `rule_ref` in shapes
   (`LANG-R013`–`R015`; align `0040` with `EVAL-R011`–`R012`), update the parser
   and the `LANG-R009` unknown-construct behavior, and add recursive fixtures.
2. **Real WebGL2 render/PNG blank.** Reproduce through `webapp/` + Chromium;
   inspect VAO/attribute/bone/color/projection; fix the renderer/API path; add a
   real-browser smoke test. Amend `0060`/`0090` if the contract changes.

Then: `0025` parameters/modules, `0110` camera/orbit (after the `0100`
amendment), `0070` animation, parity harness, editor wrapper app.

### Decisions

- Isosurfaces use six-tetrahedron subdivision with fixed watertight orientation;
  normative details are in the `0080` Changelog.
- `0080` is `Implemented`, not `Verified`; independent review is pending.
- The 1-hour extension timed out; this commit is the recovery checkpoint.
- Local commits are allowed for significant verified changes; never push or
  rewrite history.

### Open questions / blockers

- `0080` verification pending.
- Rule invocations are rejected by the parser/grammar (`0010` gap).
- Real WebGL2 rendering/PNG is blank in headless Chromium; renderer evidence is
  mock-GL only.
- `0025` is `Draft`; `0070` is `Deferred`; the camera branch is unmerged and
  needs the `0100` amendment.
- Work is local only; no remote/CI push.

### Repo state

- Branch: `main`
- Last commit: see `git -C modeler-v2 log -1` (checkpoint after `3168aca`)
- Verification: `npm run check` passes at checkpoint; traceability 96 covered
- Worktree: clean after this commit

### Cautions

- Do not redo the isosurfaces work.
- Do not reintroduce a text preprocessor.
- Verify claims before acting; update this Handover before `TASK_PROGRESS`.
- P0 end-to-end blockers take precedence over new features.
