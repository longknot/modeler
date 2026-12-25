---
id: SPEC-0170
title: Scene Camera Orbit Interaction
status: Verified
owners: [core]
created: 2026-11-18
updated: 2026-12-25
---

# SPEC-0170 — Scene Camera Orbit Interaction

## Summary

SPEC-1070 — Use the current sampled camera pose and lens during host interaction.

SPEC-0420 extends this contract with right-drag pan and optional CameraView.pan.

Apply the existing host orbit/zoom controls as a view-only offset from a sampled
scene camera. An authored `cameratarget` defines the center of rotation; without
one the host target (the origin by default) is used. Scene camera animation
continues beneath the interaction offset. The webapp attaches the existing
controls to its active canvas and exposes a Reset view button.

## Motivation

Before this extension, the webapp did not attach `attachOrbitControls`, and
scene cameras ignored host yaw/pitch/distance. Attaching controls alone would
still have left tendrils and other authored camera scenes unresponsive.
The owner requests mouse rotation comparable to the original viewer, using the
look-at target as the pivot. Retained playback must keep its zero-mesh-work path.

## Goals and Non-goals

Goals: one shared orbit-composition path for both renderers; predictable drag,
wheel zoom, roll, reset and animated-target behavior; unchanged geometry and
exports except the PNG viewpoint. Non-goals: inertial damping, new
camera modes, fov animation, two-pointer pinch, changing DSL camera evaluation,
rotating objects/lights/bones. SPEC-0420 adds the pan method. SPEC-0180 adds optional canonical CameraView.rotation.
The optional controls-only invertY preference is included.

## Terminology

| Term | Meaning |
| --- | --- |
| Authored pose | Current evaluated `CameraPose`, before host interaction. |
| Interaction state | Existing host `CameraView` yaw/pitch/distance and projection fields. |
| Pivot | Authored pose target if present, otherwise host target. |
| Neutral input | Identity interaction rotation and host distance=10; default state omits rotation. |
| Effective pose | Camera pose after interaction; supplied to both raster backends. |

## Requirements

- **CAM-R026** (MUST) A scene camera MUST compose its authored pose with the
  current host interaction rotation around the pivot using the formula below;
  neutral input MUST preserve the existing authored render frame exactly.
- **CAM-R027** (MUST) Interaction offsets MUST persist across compile, seek,
  playback, pause and resize within one view, recomposing from the current
  authored pose/target rather than accumulating per-frame transforms.
- **CAM-R028** (MUST) `resetCamera()` MUST clear the interaction offset and
  restore the authored camera view at the current scene time without seeking,
  pausing playback, or changing the authored camera/target.
- **CAM-R029** (MUST) Scene-camera zoom MUST multiply the current authored
  eye-to-pivot vector by `host.distance / DEFAULT_DISTANCE`, using existing
  positive distance clamps; host-only zoom MUST keep its existing semantics.
- **CAM-R030** (MUST) Orbit/zoom/reset MUST remain view-only: no grammar or
  track generation, geometry builds, mesh fingerprints/scans or mesh uploads
  for already uploaded geometry, and no change to scene, lights, bones or STL.
- **CAM-R031** (MUST) PNG export MUST use the effective pose with the requested
  output aspect and existing capture-snapshot isolation, leaving interaction
  state and scene time unchanged.
- **CAM-R032** (MUST) `CameraView`, `getCamera()`, control normalization,
  lifecycle and non-finite-delta handling MUST follow the host contracts with
  SPEC-0180's explicit quaternion/counter extension. The effective authored
  pose MUST NOT replace the interaction state returned by `getCamera()`.
- **CAM-R033** (MUST) `OrbitControlsOptions.invertY` MUST reverse only vertical
  orbit pointer deltas when true; omitted/false/non-boolean values MUST preserve the
  existing drag mapping. Horizontal deltas and direct `view.orbit` semantics
  are unaffected by invertY itself; SPEC-0180 separately updates direct orbit
  to current-view quaternion accumulation.

- **CAM-R041** (MUST) The webapp Reset view button MUST be disabled when no compiled active view is available, during renderer initialization, or when the host camera equals its reset pose; it MUST enable for actual orbit/pan/zoom offsets and disable again after reset or equivalent manual return, without treating authored camera playback as user changes.

## Grammar and Interface

No new DSL grammar or free-function exports. SPEC-0420 adds pan. SPEC-0180 extends CameraView
with optional canonical rotation. `OrbitControlsOptions` adds the
optional boolean `invertY` (default false). The existing `cameratarget`
directive supplies the pivot through `CameraPose.target`. Existing
`orbit(dx,dy)`, `zoom(delta)`, `resetCamera()`, `getCamera()` and
`attachOrbitControls(view, canvas, options?)` remain the host interface.
`sceneCameraFrame(pose, hostCamera, aspect)` becomes the shared internal
composition point. `cameraPoseFrame` retains its raw authored-pose meaning.

## Semantics

### Composition

Let `p` be the authored eye, `q` its normalized orientation, `c` the pivot,
`L=host.rotation` when present, otherwise `Ry(host.yaw)*Rx(host.pitch)`,
and `z=host.distance / DEFAULT_DISTANCE`. SPEC-0180 defines input accumulation.
Quaternion multiplication uses the existing Hamilton/post-multiply convention:

```text
localOffset = L
worldOffset = q * localOffset * conjugate(q)
effectiveEye = c + z * rotate(worldOffset, p - c)
effectiveOrientation = q * localOffset
```

Input signs remain SPEC-0110's; SPEC-0180 removes the pitch clamp and
post-multiplies normalized quaternion deltas in current-view axes. The local camera axes include authored roll. In target mode,
the effective view continues to look at the same pivot; its radius is unchanged
by orbit and scaled by zoom. Without an authored target, rotate the free
camera's position and orientation about the host target without inventing a
look-at constraint. A free camera at the pivot may rotate in place.

When input is neutral, call the original authored-pose conversion directly;
do not introduce rounding changes through identity quaternion operations.
Host `fov`, `near`, `far` and requested aspect still control projection. With
no scene camera, use host camera behavior as extended by SPEC-0180
for canonical quaternion interaction.

`getCamera().distance` remains the host interaction distance. For authored
cameras it controls a relative multiplier, not an absolute world-space radius;
control option limits apply to that same host distance. Reset returns it to10, clears canonical rotation and returns yaw/pitch
to0, restoring the current authored view. It does not rewind an
animated camera or freeze a moving target. Recompiling preserves interaction
state as before; a newly created view starts neutral.

### Scope and ownership

Compose the effective pose when constructing a render frame, without modifying
the sampled `CameraPose`, its target, cached tracks, skeleton matrices, light
positions or geometry. Authored lights remain world-space scene inputs.
The composition is independent of backend and applies equally to retained
and dynamic geometry plans. Direct seek and playback at identical time and
host state produce identical frame matrices. A capture snapshots that frame;
later mouse input cannot change an in-flight image.

The wrapper attaches one controls helper to each ready active canvas and
detaches it before replacing the canvas, disposing the view or unloading.
Stale async backend initialization must never attach controls. Pointer capture
allows a drag to continue beyond the canvas; release/cancel ends it. The wrapper
adds a Reset view action and a concise drag/wheel hint. Wrapper UI remains
outside the library package under ADR-0007.
The webapp opts into `invertY: true` to match the owner's preferred vertical
scene-drag direction; the library's default and direct orbit calls stay stable.

### Reset view availability

The wrapper reads getCamera(), not pointer-event history or authored frame matrices.
Compare host distance/target/pan/FOV/near/far with createDefaultCamera; optional pan
is zero by default. Canonical rotation takes precedence over cached yaw/pitch;
identity quaternion signs are equivalent. Without rotation, yaw/pitch are periodic.
Use relative tolerance1e-10 for scalar reset-state comparison (angular identity
uses1e-10 absolute). Floating-point residue after inverse actions is neutral.
No-op clicks/drags/wheel events do not enable Reset. Compile/source edits, seek,
playback, parameter/asset updates and resizing reflect actual retained camera state;
new renderer instances start neutral. Read state after view rendering and reset,
including a failed draw after the camera changed. No library API or controls change.

CAM-R041 tests: browser-harness/reset-view.test.ts pure reset-state equivalence;
native wrapper test for initial/no-op/orbit/pan/zoom/inverse/reset/edit/animation/
backend lifecycle behavior on WebGL2 and WebGPU. Existing orbit/reset/PNG regressions
remain required; reset clicks in tests first establish a changed pose when needed.

## IR Mapping

The evaluator's `CommandStream.camera` and `CameraPose.target` remain authored
world-space outputs. The interaction state remains outside serialized IR.
Only `RenderFrame.viewProjection` and `cameraPosition` change. Existing render
backends and shaders receive the same frame layout. No `irVersion` change.

## Errors and Edge Cases

No new error codes. Preserve CAM-E001 control validation, CAM-E002 invalid
camera pose, and API-E001 lifecycle errors. Non-finite orbit/zoom deltas remain
ignored. Invalid/non-finite authored position, orientation or pivot, or a
non-finite derived eye, is CAM-E002. Existing positive distance clamps remain; SPEC-0180 removes pole limits.
No additional evaluation is attempted to recover an invalid camera.
No target uses the host target; a target equal to the eye remains invalid in
authored look-at mode under SPEC-0120. Pointer detach is idempotent and stale
events do not affect a disposed or replacement view.

## Acceptance Criteria

```gherkin
Given an authored eye at [2,3,-8] looking at [2,3,0]
When orbit(0.5,0) is applied with neutral zoom
Then the effective eye is [10,3,0] within floating-point tolerance
And the target projects to the center and the orbit radius stays8

Given manual yaw/pitch/zoom and a moving camera/target track
When playback and direct seek reach the same time
Then both submit identical effective camera frames
And resetCamera restores the authored pose at that time without rewinding

Given retained geometry and a captured current STL
When mouse orbit, wheel zoom, reset and PNG export occur
Then the viewpoint changes without grammar, track or mesh work
And STL bytes and bone/light inputs remain unchanged

Given an active drag and a switch between WebGL2 and WebGPU
When the old canvas is replaced and the new preview becomes ready
Then old input no longer affects the view and the new canvas has working controls
```

```gherkin
Given identical downward pointer drags with invertY false and true
When the controls dispatch normalized deltas to orbit
Then horizontal yaw changes identically and vertical pitch changes oppositely
And direct orbit calls and omitted-option behavior remain unchanged
```

## Test Plan

| Requirement | Test |
| --- | --- |
| CAM-R026 | `test/conformance/camera-rule/interaction.test.ts` — `[CAM-R026] orbits around the authored target and preserves neutral/free/rolled poses` |
| CAM-R027 | Same file — `[CAM-R027] preserves offsets across camera animation seek compile and resize` |
| CAM-R028 | Same file — `[CAM-R028] resets to the authored pose at current time` |
| CAM-R029 | Same file — `[CAM-R029] zooms relative to authored radius with existing clamps` |
| CAM-R030 | Same file — `[CAM-R030] changes only frame camera inputs without mesh work` |
| CAM-R031 | Same file — `[CAM-R031] captures the effective pose without state mutation` |
| CAM-R032 | Same file — `[CAM-R032] preserves host state input and lifecycle semantics` |
| CAM-R033 | Same file — `[CAM-R033] reverses vertical pointer input only when requested` |
| CAM-R041 | `../modeler-playground/test/conformance/browser-harness/reset-view.test.ts` reset equivalence/offsets; webapp native `[CAM-R041] Reset view follows actual user offsets` |

Extend the existing CAM-R016 test to assert effective movement under the now
defined precedence; retain all state and reset assertions. Browser tests in
the separate webapp exercise real mouse drag, wheel, reset, PNG/STL invariance,
and control teardown across both backends, with WebGPU required for verification.

Implementation order: approve companion amendments; write tagged math/API
tests and observe the missing interaction; add shared pose composition; attach
existing wrapper controls and reset; run full check and browser tests; obtain
independent conformance review before Implemented/Verified.

## Parity Notes

Restores interactive scene inspection using existing v2 pointer/zoom APIs.
Legacy's mouse matrix and axis correction are not adopted. The scene remains
unchanged while the camera orbits a defined target; STL stays camera-independent.
SPEC-0180 removes pole clamps using quaternion interaction. Single-pointer
input and v2 coordinate conventions remain intentional differences.

## Open Questions

None blocking. Decisions: compose persistent local camera-axis offsets on the
live authored pose; use authored target then host target; zoom is relative;
reset clears manual offsets; do not alter lights/bones or public CameraView.

## Changelog

- 2026-12-25 — SPEC-1070 — Use the current sampled camera pose and lens during host interaction.

- 2026-11-18 — SPEC-0180 and companion amendments Implemented and Verified
  after independent conformance-reviewer PASS. Current-view quaternion
  accumulation replaces absolute angle reconstruction and removes pole clamps;
  shared host/scene composition preserves target pivots, zoom, reset and invertY.
  Eleven new tagged tests include noncommuting inputs, repeated poles, 5000
  mixed drags, snapshots, legacy state, invalid/sparse quaternions and extreme
  finite inputs. Full check with all three real-browser suites passes 736 tests /
  192 files; traceability has 263 IDs / 257 covered, six superseded and no active
  gaps or orphan tags. All 15 wrapper browser cases pass with WebGPU required,
  including mixed-order drags and repeated turns on both backends. Circularity
  tests now explicitly select sphere.mdg, preserving the current sample order.

- 2026-11-18 — Approved SPEC-0180 and companion amendments under ADR-0009
  after independent spec-reviewer approval and self-review of quaternion order,
  poles, API compatibility, modulo units, snapshots, errors and tagged tests.
  The owner explicitly requested current-view accumulation and no pitch limit.
  Old clamping assumptions are intentionally replaced, not retained implicitly.

- 2026-11-18 — Reopened for SPEC-0180's owner-requested quaternion accumulation
  and unlimited vertical rotation. Optional CameraView.rotation is authoritative;
  old angle fields are wrapped counters after interaction. Default/reset shape,
  zoom, invertY, geometry and track interpolation stay unchanged. Changes are
  reviewed/approved before implementation.

- 2026-11-18 — SPEC-0170 and companion changes Implemented and Verified after
  independent conformance review PASS. Shared sceneCameraFrame composes orbit
  and relative zoom with the current authored camera/target; neutral frames,
  roll, host state and geometry remain intact. Controls-only invertY reverses
  vertical dragging in the webapp without changing default/direct orbit or
  horizontal input. Reset works at current time and on an edited-source preview.
  Full check with all three real-browser suites passes 725 tests / 191 files;
  all eight new CAM-R026–R033 requirements are covered. Traceability: 259 IDs /
  253 covered, six superseded, no uncovered active IDs or orphan tags. All 15
  webapp browser cases pass with WebGPU required, including real mouse, wheel,
  reset, PNG/STL invariance and backend control teardown. An obsolete reference
  to removed shapes.mdg in the loading test now uses sphere.mdg, keeping every
  loading/repeated-file/failure-recovery assertion.

- 2026-11-18 — CAM-R033 Approved under ADR-0009 after independent review
  accepted the behavior and required two documentation corrections. Non-goals
  now permit the optional controls preference and SPEC-0110 is reopened until
  verified. Added explicit vertical-direction acceptance criteria; self-review
  confirmed default/direct-orbit compatibility and testability before code.

- 2026-11-18 — Owner observed inverted vertical dragging in the webapp. Add
  optional controls-only `invertY` and have the webapp opt in, preserving the
  default library mapping and existing direct-orbit contracts. Reopened for
  independent review before implementing this addition.

- 2026-11-18 — Approved the SPEC-0170 interaction contract/companion changes
  under ADR-0009 after independent spec-reviewer approval and self-review of
  structure, stable IDs, deterministic quaternion composition, neutral-frame
  compatibility, lifecycle, error handling, acceptance cases and tagged tests.
  The owner requested mouse rotation around the look-at target; no API/IR
  additions are required. Implementation follows this approval.

- 2026-11-18 — Created for owner-requested webapp mouse rotation around the
  scene look-at target. Companion camera/API precedence amendments precede code.

- 2026-12-02 — Approved SPEC-0420 pan extension under ADR-0009 after self-review; existing orbit/zoom contracts retained.

- 2026-12-02 — SPEC-0420 pan amendment Implemented and Verified after independent reviews; full check897pass/19existing skips and actual webapp right-drag/PNG/reset regression pass.

- 2026-12-05 — Proposed owner-requested CAM-R041 reset availability based on actual host camera state, with quaternion/periodic equivalence and backend/animation lifecycle semantics.

- 2026-12-05 — CAM-R041 amendment approved under ADR0009 after independent review and authoring self-review; preserve reset for changed last compiled view while source is edited, and refresh after failed draws. Plan: private reset-state helper + render/reset/export UI refresh; tagged CPU identity/offset cases and native camera lifecycle/regressions.

- 2026-12-05 — CAM-R041 implemented with private effective-state comparison and render/reset finally refresh. Tagged CPU2/2 pass; native availability case passes both backends (including playback, inverse/no-op input, source edits/compile and deliberate failed draw); existing orbit/reset/PNG and pan regressions pass. Full check pending.

- 2026-12-05 — CAM-R041 Verified after independent conformance PASS. Full check
  exit0:1172pass/33 optional skips,264 files pass/9 skip; wrapper/library builds
  pass. CPU2/2 and native both-backend availability/playback/inverse/failure case
  pass; existing orbit/reset/PNG/pan regressions pass. Final public HTML/JS/CSS
  match build. No API changes, new coverage gaps or legacy modifications.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
