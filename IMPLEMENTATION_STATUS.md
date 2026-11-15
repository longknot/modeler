# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Iteration: 8 (`LOOP_ITERATION=8`)
- Objective: P0 end-to-end blockers — rule invocations
- Requirement IDs/status: `LANG-R013`–`LANG-R016`, `LANG-E015`, `EVAL-R011`–
  `EVAL-R012`; `SPEC-0010` and `SPEC-0040` `Verified`, `SPEC-0035` unchanged
  (`Verified`). Rule invocations are now implemented end-to-end.

### Completed

- P0 #1 rule invocations:
  - `SPEC-0010` amended: shape bare identifiers are rule references, forward and
    recursive references allowed, `LANG-E015` drawable-name collision, and
    duplicate rule names form ordered rule groups (`LANG-R016`). This resolves
    the previous `0010`/`0040`/`0035` conflict over duplicate rules.
  - `SPEC-0040` amended with `EVAL-R011`/`EVAL-R012`: shape rule references
    schedule the matching group with the invoking frame at `depth + 1`, obey
    traversal/limits, resolve case-sensitively, and unknown names are
    `EVAL-E006`.
  - Parser: classifies transform key → declared isosurface → drawable → rule
    reference; preserves rule-reference spelling; rejects drawable collisions;
    permits duplicate rule declarations. Unknown identifiers after a rotation are
    now rule references (not `LANG-E007`); a recognized unit after a
    non-rotation value remains `LANG-E009`.
  - Tests: `test/conformance/language/rule-references.test.ts` (`LANG-R013`–
    `R015`), `rules.test.ts` (`LANG-R016`),
    `test/conformance/evaluator/rule-invocations.test.ts` (`EVAL-R011`/`R012`),
    and fixture `test/fixtures/models/lang-rule-references.mdg` (recursive
    tree).
- Evidence: `npm run check` passes — **368 tests / 96 files**, build, spec-lint
  (14 specs / 122 requirements), traceability **102 covered**. Earlier `0080`
  work remains `Implemented` pending independent verification.

### Next task

P0 #2 — **Real WebGL2 render/PNG blank**. Reproduce through the `webapp/` sample
with Chromium/SwiftShader; inspect `GeometryBuffers` (positions/colors/bones/
normals), VAO/attribute locations/strides, bone upload, color upload, and
projection. Fix the renderer/API path, then add a real-browser smoke test that
asserts non-black pixels. Amend `0060`/`0090` first if the contract changes.
Acceptance evidence: sample model renders visibly; `exportPNG` is non-black;
tagged/real-browser test.

Then: `0025` parameters/modules, `0110` camera/orbit (needs the `0100` camera
amendment), `0070` animation, parity harness, editor wrapper app.

### Decisions

- Rule references are ordinary IR command invocations; resolution stays in the
  evaluator (`EVAL-R009`/`EVAL-R011`), not the parser or lowering.
- Duplicate rule names are valid and form rule groups; only duplicate selectors
  are `LANG-E011` (`LANG-R016`).
- Drawable-name collisions are parse errors (`LANG-E015`). Rule names that
  collide with transform keys remain allowed but are shadowed by transform-key
  precedence; existing fixtures use such names only as startshapes/declarations.
- `LANG-E007` is now reserved/unreachable for unknown identifiers because they
  are legal rule references; unit validation is `LANG-E009` on non-rotations.
- Isosurface forward references are allowed for non-drawable names; declaration
  order still matters when an isosurface name collides with a drawable/transform
  key.
- Isosurfaces use six-tetrahedron subdivision; `0080` remains `Implemented`.
- Local commits only; never push or rewrite history.

### Open questions / blockers

- `0080` independent verification is still pending.
- Real WebGL2 rendering/PNG is blank in headless Chromium; renderer evidence is
  mock-GL only.
- `0025` is `Draft`; `0070` is `Deferred`; camera branch `spec/0110-camera` is
  unmerged and needs the `0100` amendment.
- Work is local only; no remote/CI push.

### Repo state

- Branch: `main`
- Last commit: this iteration's rule-invocation/checkpoint commit (see
  `git -C modeler-v2 log -1`)
- Verification: `npm run check` green (368 tests / 96 files; 122 requirements,
  102 covered)
- Worktree: clean after this commit

### Cautions

- Do not redo rule-invocation or isosurface work.
- Do not reintroduce a text preprocessor.
- Do not re-add duplicate-rule rejection: rule groups require duplicates.
- Verify claims before acting; update this Handover before `TASK_PROGRESS`.
- P0 end-to-end blockers take precedence over new features.
