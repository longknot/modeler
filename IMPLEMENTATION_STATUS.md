# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Iteration: 12 (`LOOP_ITERATION=12`)
- Objective: implement and verify the camera/orbit interaction and close the
  remaining `0080` verification question.
- Requirement IDs/status: `SPEC-0110` is new and `Verified` (`CAM-R001`–`R010`);
  `SPEC-0100` is `Verified` again including `API-R018` and amended
  `API-R013`/`API-R015`; `SPEC-0080` is `Verified`. All non-deferred
  requirements are implemented and verified.

### Completed

- **`0110` camera/orbit implemented end-to-end**:
  - `src/camera/` adds pure camera math (`createDefaultCamera`, orbit/zoom
    clamps, `lookAt`/`perspective`/`viewProjection`, `cameraFrame`), a DOM-safe
    `attachOrbitControls` (Pointer Events, capture, `touch-action`, wheel
    `preventDefault`), and `CameraError` `CAM-E001`.
  - `ModelerView` adds `getCamera`/`orbit`/`zoom`/`resetCamera`/`resize`; root
    exports `CameraView`, `OrbitControlsOptions`, `CameraError`,
    `attachOrbitControls`, and `Vec3`.
  - Compile, camera changes, and `exportPNG` now render the camera frame
    (`viewProjection` + `cameraPosition`) with an identity bone matrix.
    `exportPNG` uses the requested aspect per call and restores the view aspect;
    STL remains camera-independent.
  - 30 tagged camera tests in `test/conformance/camera/`; `API-R018` is tagged
    in state/controls/lifecycle tests. Updated `API-R013`/`API-R015` tests away
    from the old identity frame.
- **`0080` verification closed**: the watertight primitive test now also asserts
  every emitted triangle has a strictly positive squared cross product, and the
  spec documents the zero-area clause as defensive/unreachable for the
  fixed non-degenerate subdivision. No requirement was weakened.
- **Spec governance**: added the `CAM` area to `SPEC-0000`; `0100` camera
  defaults reconciled with `0110` (`near = 0.01`, `far = 20000`); independent
  `spec-reviewer` and `conformance-reviewer` rounds both returned PASS after
  fixes.
- Verification: `npm run check` green — 119 files / 450 tests, spec-lint 15
  specs / 138 requirement IDs, traceability 138 requirements / 127 covered (the
  11 uncovered are `Deferred`/`Superseded`), build + declarations pass.
- Code/verification commit: `d3c4c81` (`Implement and verify camera interaction;
  close isosurface verification`).

### Next task

- No non-deferred specification requirement remains. The only outstanding items
  are explicitly deferred/out-of-spec P3 work:
  - legacy parity harness (`scripts/parity.ts` is still a stub);
  - separate editor wrapper application (ADR-0007; not part of the library);
  - `0070-animation` stays `Deferred`.
- If the owner un-parks P3, start with the parity harness: read the
  `legacy-parity` skill, define the comparison contract in a spec/ADR if needed,
  then implement `npm run parity` with tagged evidence. Do not implement `0070`
  without un-deferring it first.

### Decisions

- `0110` approved/verified under ADR-0009 after self-review plus independent
  spec and conformance reviews; the `CAM` area was added to `0000`.
- `orbit(dx, dy)` takes fractional canvas-extent deltas; `attachOrbitControls`
  normalizes pointer pixels. `resize` supplies aspect for injected backends;
  host canvases use their backing size. `exportPNG` uses the requested aspect
  per call and restores the view frame afterward.
- Camera defaults: `distance = 10`, `fov = 40°`, `near = 0.01`,
  `far = 20000`, distance `[0.1, 10000]`, pitch `±(π/2 − 0.01)`.
- `ISO-R006`'s zero-area clause is defensive; evidence is the positive-area
  assertion in the watertight test plus the documented geometry argument.
- Local commits only; never push or rewrite history.

### Open questions / blockers

- None blocking spec compliance.
- Real WebGL2 was previously verified with headless Chromium/SwiftShader, not a
  physical GPU.
- P3 parity/editor work has no approved spec yet; do not write library code for
  it without one.

### Repo state

- Branch: `main`
- Last code/verification commit: `d3c4c81`
- Verification: `npm run check` green (119 files / 450 tests; 138 requirements,
  127 covered; 11 deferred/superseded); build passes.
- Worktree: clean apart from this handover commit.

### Cautions

- Do not redo the camera or `0080` verification work.
- Do not reintroduce an identity render frame for `compile`/`exportPNG`; the
  camera frame and `cameraPosition` are required.
- Keep `attachOrbitControls` DOM-free until called (duck-typed canvas check);
  importing the root must stay side-effect free.
- Do not weaken `ISO-R006` or remove the positive-area assertion.
- Do not implement `0070` or P3 work without an approved spec/un-deferral.
- Verify claims before acting; update this Handover before `TASK_PROGRESS`.
