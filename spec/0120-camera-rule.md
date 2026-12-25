---
id: SPEC-0120
title: Scene Camera Rule
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-12-25
---

# SPEC-0120 — Scene Camera Rule

## Summary

SPEC-1070 — Allow direct live transforms on one untargeted camera frame.

Defines the first scene-camera iteration: a `camerarule` supplies a free
position/orientation pose sampled at time `t`, using the same quaternion
transform logic as geometry. The pose is used by rendering and PNG export. This
iteration supports an optional look-at target and does not change the host
orbit camera API.

## Motivation

The original modeler camera is a free pose (`Pos` plus `Dir`/`Conj`), while the
v2 host camera is orbit-only. Scene authors need camera tracks that can rotate
freely, including roll, using the same `rx`/`ry`/`rz` quaternion composition as
shapes. Target support is implemented; SPEC-0170 defines mouse/orbit
composition while variable fov remains deferred.

## Goals and Non-goals

**Goals**

- Evaluate `camerarule` as a track and sample a camera pose at `t`.
- Use the pose orientation quaternion directly; local forward is `+Z`, local up
  is `+Y` in the pose frame.
- Use the scene camera pose for rendering and PNG export.
- Support an optional target rule and derive a resolved look-at orientation
  that preserves pose roll.
- Preserve the host API with SPEC-0180's additive canonical rotation and
  unrestricted input; compose scene interaction under SPEC-0170/0180.

**Non-goals**

- Per-camera or animated fov, near/far, or camera modes.
- Mouse gesture handling (SPEC-0110); interaction composition is SPEC-0170.
- Multiple named camera rules or directional/spot camera concepts.
- Target orientation, scale, color, or weight; only target position is used.

## Terminology

| Term | Meaning |
| --- | --- |
| Camera rule | The rule named by `camerarule`. |
| Camera pose | `{ position: Vec3, orientation: Quat, target?: Vec3 }` sampled at `t`. |
| Target rule | The rule named by `cameratarget`. |
| Resolved orientation | The quaternion built from look-at forward and pose up/roll. |
| Scene camera | The pose used for the effective view when a camera rule exists. |
| Host camera | The existing orbit `CameraView` controlled through the API. |

## Requirements

- **CAM-R011** (MUST) When `SceneDef.settings.camerarule` is non-null, the
  evaluator MUST evaluate that rule as a track and produce a `CameraPose` at
  `options.t`. Without a camera rule, no scene camera pose is produced.
- **CAM-R012** (MUST) The pose position and orientation MUST come from the track
  sample at `t`; the orientation MUST be normalized and used with local forward
  `+Z` and local up `+Y`. Scale, color, and weight are ignored.
- **CAM-R013** (MUST) The camera pass MUST run with independent RNG/selector/hash/
  frontier state and MUST NOT emit geometry or lights. Geometry-emitting
  drawables and isosurfaces are inert.
- **CAM-R014** (MUST) A camera rule with no frames or a non-finite/degenerate
  pose is `CAM-E002`; an unknown camera rule is `EVAL-E009`.
- **CAM-R015** (MUST) The API MUST use the scene camera pose for on-screen
  rendering and `exportPNG` when present. Without a camera rule it MUST use the
  existing host `CameraView`. Scene poses are composed with host interaction
  under SPEC-0170. `exportSTL` MUST remain camera-independent.
- **CAM-R016** (MUST) `CameraView`, `getCamera`, `orbit`, `zoom`, and
  `resetCamera` MUST follow the host contracts, extended by SPEC-0180 with
  optional canonical rotation, wrapped counters and unrestricted current-view
  accumulation. Effective scene-camera composition follows SPEC-0170/0180.
- **CAM-R017** (MUST) The scene camera pose MUST be refreshed on compile, `seek`,
  and playback ticks without recompiling.
- **CAM-R018** (SHOULD) The evaluated camera pose SHOULD be exposed as
  `CommandStream.camera` adjacent to commands and lights for hosts and tests.
- **CAM-R019** (MUST) Until a later fov decision, the scene camera MUST use the
  host camera's `fov`, `near`, and `far` for projection.
- **CAM-R020** (MUST) The parser MUST accept `cameratarget NAME` as a top-level
  directive. At most one `cameratarget` may appear in the flattened program;
  duplicates are `LANG-E011`.
- **CAM-R021** (MUST) When a target rule is declared, the evaluator MUST evaluate
  it as a track at `t` and use only its sampled position. The target pass MUST
  use independent RNG/selector/hash/frontier state. An empty or non-finite
  target is `CAM-E002`; an unknown target rule is `EVAL-E009`.
- **CAM-R022** (MUST) In target mode the camera eye is the camera pose position,
  forward is `normalize(target - eye)`, and up is the camera pose's local `+Y`
  projected perpendicular to forward. The resolved orientation MUST be built
  from the resulting orthonormal basis, preserving pose roll.
- **CAM-R023** (MUST) A target declared without a `camerarule` is `CAM-E002`.
- **CAM-R024** (MUST) A target equal to the eye, a degenerate basis, or up
  parallel to forward is `CAM-E002`.
- **CAM-R025** (MUST) `CameraPose.target` MUST be present when target mode is
  active and MUST contain the sampled target position. The resolved orientation
  MUST be the authored input to SPEC-0170 composition for rendering and PNG.

## Grammar and Interface

The `camerarule` directive already exists in `SPEC-0010`/`SPEC-0035`.

```ts
export interface CameraPose {
  readonly position: Vec3;
  readonly orientation: Quat;
  readonly target?: Vec3;
}

export interface Settings {
  readonly camerarule: string | null;
  readonly cameraTarget: string | null;
}

export interface CommandStream {
  readonly irVersion: 1;
  readonly commands: readonly Command[];
  readonly lights?: readonly Light[];
  readonly camera?: CameraPose;
}

export function cameraPoseFrame(
  pose: CameraPose,
  fov: number,
  aspect: number,
  near: number,
  far: number,
): { readonly viewProjection: Float32Array; readonly cameraPosition: Vec3 };
```

## Semantics

- The camera rule and target rule are evaluated as tracks: `FRAME` captures
  keyframes; track rate uses the rule `fps`, else scene `fps`, else `24`.
- Without a target, the sampled orientation is normalized. Local forward is
  `+Z` and local up is `+Y`; the effective target is `position + forward`.
- With a target, only the target position is used. `forward = normalize(target -
  eye)`, `upHint = rotate(pose.orientation, +Y)`, `right = normalize(cross(upHint,
  forward))`, and `up = normalize(cross(forward, right))`. The resolved
  orientation is built from the `[right, up, forward]` basis.
- The view is `perspective * lookAt(eye, eye + forward, up)`.
- A target without a camera rule, a target at the eye, a non-finite target, or a
  degenerate/parallel up basis is `CAM-E002`.
- The camera pass uses its own evaluator state; it does not affect geometry or
  lights.
- Host state follows SPEC-0180 quaternion accumulation and snapshot semantics.
  The effective frame composes the scene pose with that rotation under
  SPEC-0170/0180; neutral input reproduces the authored view exactly.

## IR Mapping

- `CommandStream.camera?: CameraPose` is additive within `irVersion` 1.
- `SceneDef.settings.camerarule` and `cameraTarget` remain source declarations.
- `CameraPose.target` is present only in target mode.
- Camera pose and target are evaluated output, never stored in `SceneDef`.

## Errors and Edge Cases

- Unknown `camerarule` or `cameratarget` rule → `EVAL-E009`.
- Empty camera/target track, non-finite target, target at eye, degenerate pose,
  or target without camera rule → `CAM-E002`.
- A camera or target rule containing geometry drawables is still evaluated as a
  track; non-`FRAME` drawables are ignored.
- No camera rule → no `CommandStream.camera`; host camera is used.

## Acceptance Criteria

```gherkin
Given a camerarule with FRAME keyframes
When the scene is evaluated at t
Then CommandStream.camera contains the interpolated pose

Given a camera pose at [0,0,-10] with identity orientation
When the frame is rendered
Then the camera looks toward +Z with +Y up

Given a scene camera rule and a host CameraView
When compile, seek, or exportPNG runs
Then the scene pose defines viewProjection and cameraPosition

Given a camera rule with no FRAME
When evaluation runs
Then CAM-E002 is returned

Given a camerarule and a cameratarget
When the scene is evaluated
Then forward points from the camera eye to the target position
And the resolved orientation preserves the pose roll

Given a target without a camerarule
When evaluation runs
Then CAM-E002 is returned
```

## Test Plan

| Requirement | Test |
| --- | --- |
| CAM-R011 | `test/conformance/camera-rule/pose.test.ts` — `[CAM-R011] ...` |
| CAM-R012 | `test/conformance/camera-rule/pose.test.ts` — `[CAM-R012] ...` |
| CAM-R013 | `test/conformance/camera-rule/state.test.ts` — `[CAM-R013] ...` |
| CAM-R014 | `test/conformance/camera-rule/errors.test.ts` — `[CAM-R014] ...` |
| CAM-R015 | `test/conformance/camera-rule/render-export.test.ts` — `[CAM-R015] ...` |
| CAM-R016 | `test/conformance/camera-rule/host-camera.test.ts` — `[CAM-R016] ...` |
| CAM-R017 | `test/conformance/camera-rule/time.test.ts` — `[CAM-R017] ...` |
| CAM-R018 | `test/conformance/camera-rule/output.test.ts` — `[CAM-R018] ...` |
| CAM-R019 | `test/conformance/camera-rule/render-export.test.ts` — `[CAM-R019] ...` |
| CAM-R020 | `test/conformance/camera-rule/target.test.ts` — `[CAM-R020] ...` |
| CAM-R021 | `test/conformance/camera-rule/target.test.ts` — `[CAM-R021] ...` |
| CAM-R022 | `test/conformance/camera-rule/target.test.ts` — `[CAM-R022] ...` |
| CAM-R023 | `test/conformance/camera-rule/target.test.ts` — `[CAM-R023] ...` |
| CAM-R024 | `test/conformance/camera-rule/target.test.ts` — `[CAM-R024] ...` |
| CAM-R025 | `test/conformance/camera-rule/target.test.ts` — `[CAM-R025] ...` |

## Parity Notes

Legacy stores a free camera pose and derives the view from inverse orientation
plus translation. This specification intentionally uses the shape quaternion and
explicit `+Z` forward / `+Y` up instead of reproducing legacy's fixed axis
correction and mouse quaternion. The optional target is a new additive feature;
fov remains deferred and mouse behavior is specified by SPEC-0170.

## Open Questions

- Scene fov ownership and animation.
- Host orbit/mouse precedence and reset are resolved by SPEC-0170.
- Whether a global mode is ever needed to disable a declared target.

## Changelog

- 2026-12-25 — SPEC-1070 — Allow direct live transforms on one untargeted camera frame.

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

- 2026-11-18 — SPEC-0180 explicitly extends CAM-R016 host state/update semantics
  with canonical quaternion accumulation and removes pole clamps; authored
  camera/track evaluation is unchanged. Reopened for companion approval.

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

- 2026-11-18 — Approved the SPEC-0170 interaction contract/companion changes
  under ADR-0009 after independent spec-reviewer approval and self-review of
  structure, stable IDs, deterministic quaternion composition, neutral-frame
  compatibility, lifecycle, error handling, acceptance cases and tagged tests.
  The owner requested mouse rotation around the look-at target; no API/IR
  additions are required. Implementation follows this approval.

- 2026-11-18 — Companion amendment for SPEC-0170: define scene/host interaction
  composition in CAM-R015/R016/R025 while keeping pure evaluated camera/target,
  host state and projection contracts unchanged. Reopened for review before
  implementing effective orbit/zoom; neutral authored frames remain identical.

- 2026-11-15 — Added optional `cameratarget` look-at support (`CAM-R020`–
  `CAM-R025`), resolved quaternion orientation with pose roll, independent
  target pass, and target metadata on `CameraPose`. Verified with tagged
  target/IR/API tests; `npm run check` is green.

- 2026-11-15 — Implemented and verified: free pose, no target, host projection
  parameters, host camera unchanged. Tagged CAM-R011–CAM-R019/API-R021 tests;
  `npm run check` is green.
