---
id: SPEC-1360
title: Programmatic world-space camera
status: Verified
owners: [core]
created: 2026-12-30
updated: 2026-12-30
---

# SPEC-1360 — Programmatic world-space camera

## Summary

Let a host place the main camera directly and read its resolved world pose.

## Motivation

A chase camera needs to follow a moving vehicle without declaring live
camera parameters or duplicating the renderer's projection in the host.

## Goals and Non-goals

Support look-at and quaternion inputs on synchronous and asynchronous views.
Keep existing lens controls. Exclude clipping plane controls, follow behavior,
collision, camera-relative rendering, MDG changes and scene serialization.

## Terminology

The underlying pose is the current authored camera or default host camera,
with orbit, pan and zoom composed as in SPEC-0170 and SPEC-0420. An override
is a per-view world pose that takes precedence over that composition.

## Requirements

- **CAM-R048** (MUST) setCamera MUST validate and snapshot a complete look-at or quaternion pose under the input rules below.
- **CAM-R049** (MUST) getCameraPose MUST return a detached effective world pose including pending live edits, without drawing.
- **CAM-R050** (MUST) Camera overrides MUST follow the precedence and lifecycle rules below including clearCamera and resetCamera.
- **CAM-R051** (MUST) The main frame, PNG and projection queries MUST use the same effective camera with the existing aspect and field of view conventions.
- **CAM-R052** (MUST) Pose changes MUST use ordinary redraw batching without changing time, resampling geometry or uploading resident geometry.

## Grammar and Interface

Export both types at the package root. Use existing Vec3 and Quaternion tuples.

```ts
interface CameraPose { readonly position: Vec3; readonly orientation: Quaternion }
type CameraInput =
  | { readonly position: Vec3; readonly target: Vec3; readonly up?: Vec3; readonly orientation?: never }
  | (CameraPose & { readonly target?: never; readonly up?: never });
// ModelerView
setCamera(input: CameraInput): void;
getCameraPose(): CameraPose;
clearCamera(): void;
```

## Semantics

Use dense finite number arrays of exact length three or four. Treat undefined
optional fields as absent. Require exactly one of target and orientation.
Normalize quaternions as in SPEC-1060 (XYZW, norm greater than 1e-12).
Local +Z is forward and +Y is up. To aim at a target, normalize target
minus position to F and the up hint to U. Form local X from normalized
U cross F and local Y from F cross X. Re-orthogonalize the basis
against F to limit rounding near parallel inputs. Return a normalized
orientation.

Use +Y when up is absent, substituting +Z if the default is parallel
to F. Reject nonfinite or at most 1e-12 lengths for the direction, up
or U cross F before normalizing the cross product (after default fallback).
Use the same threshold for the default fallback. Form the view from the
override direction directly so adding a unit step to a distant eye cannot
erase it. Reject positions whose magnitude cannot be represented as a
finite Float32. No arbitrary scene travel limit. Copy the pose on input and both vectors on every
read. Expose only position and unit orientation, with equivalent quaternion
signs allowed. A returned pose is valid input for setCamera.

The override works before compilation and persists across compile, seek,
playback, live changes and resize until explicitly cleared or reset.
Underlying camera tracks still evaluate and validate normally. Ignore
orbit, pan and zoom during the override, preserving prior offsets. getCamera
continues to expose interaction state and the effective lens. setFov and
authored lens behavior are unchanged. clearCamera removes only the override
and reveals the current underlying pose. Clearing without an override is
a no-op. resetCamera clears the override and performs the usual interaction
and lens reset. Without a scene the underlying pose uses the current host
camera, initially [0,0,10] looking down -Z.

Each set and active clear requests one ordinary redraw when compiled and
available, deferred within update scopes. Pose reads resolve pending samples
as needed without drawing or emitting progress. Pose edits alone do not
evaluate grammar, modify geometry exports or advance the timeline.
Preserve existing behavior when no override is active. These rules extend
API-R018 and API-R021 and supersede the usual orbit composition only
while an override is active.

## IR Mapping

Store the override outside the evaluated scene. Use existing main-frame
viewProjection and cameraPosition for every backend. No IR or shader changes.

## Errors and Edge Cases

Throw ModelerError API-E004 on invalid input before changing state or drawing.
All three methods throw API-E001 after disposal. Restore the previous override
if an immediate set, clear or reset draw throws, propagating the error.
A failed immediate reset also restores the previous orbit state and lens. Existing deferred
batch failure semantics remain unchanged.

## Acceptance Criteria

- Given a target or equivalent quaternion, when looking at a point then it
  projects to the center and the center screen ray faces it.
- Given an animated camera, when overridden during a seek and cleared then
  the new authored pose and saved interaction offsets are visible.
- Given a live model, when a pose and camera change in one batch then queries
  see the new state and the backend receives one final frame.

## Test Plan

Use test/conformance/camera/programmatic.test.ts. Implement input conversion
and public types, then view state and frame selection, then documentation.

| Requirement | Tagged case |
| --- | --- |
| CAM-R048 | Look-at, poles, roll, normalization, mutation and invalid input |
| CAM-R049 | Default, orbit, authored and live snapshots and round trip |
| CAM-R050 | Precompile, controls, seek, clear, reset, disposal and failure |
| CAM-R051 | Main frame, aspect, FOV, projection, screen rays and PNG |
| CAM-R052 | Batched live poses, geometry exports, redraw and upload counts |

## Parity Notes

Additive host API independent of legacy interaction controls.

## Open Questions

None.

## Changelog

- 2026-12-30 — Verified after independent conformance review, library checks,
  workspace traceability and native WebGL2 and WebGPU checks. The final
  focused run covers both reset rollback and a nearly parallel up hint.
  A WebGPU path-tracing smoke test verified camera changes in PNG capture.

- 2026-12-30 — Approved clarifications after conformance review and self-review
  under ADR-0009. Preserve the full camera on immediate reset failure and
  preserve the specified forward direction for near-parallel up hints.

- 2026-12-30 — Implemented CAM-R048 through CAM-R052 on the shared view.
  Added tagged conformance tests and a native browser check.

- 2026-12-30 — Approved this extension and its SPEC-0100 amendment under
  ADR-0009 after independent and self-review. An absolute pose keeps host
  control independent of the MDG and saved orbit offsets. Direct basis
  construction preserves orientation at large coordinates.

- 2026-12-30 — Proposed absolute host poses and a resolved pose query for interactive scenes.
