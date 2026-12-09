---
id: SPEC-0180
title: Unrestricted View-Relative Quaternion Orbit
status: Verified
owners: [core]
created: 2026-11-18
updated: 2026-12-04
---

# SPEC-0180 — Unrestricted View-Relative Quaternion Orbit

## Summary

Accumulate interactive camera rotation as a normalized quaternion rather than
reconstructing it from yaw/pitch totals. Every drag uses the current camera's
local axes; both host and authored cameras can pass continuously through poles
and complete any number of turns. Preserve target pivots, relative scene zoom,
the webapp's invertY preference, retained geometry and current-time reset.

## Motivation

SPEC-0170 derives each frame's offset from yaw/pitch relative to the authored
camera, and SPEC-0110 clamps pitch. After combined drags this no longer feels
relative to the currently displayed view, and vertical rotation stops near90°.
The owner requests the quaternion behavior used by the original viewer.

## Goals and Non-goals

Goals: current-view rotation, unrestricted turns, stable unit orientation,
shared host/scene rendering math, snapshot-safe public state and unchanged
geometry/animation/export scope. Non-goals: arcball sphere mapping, inertia,
pan, changing DSL track interpolation, removing positive zoom limits, or
reproducing legacy axis corrections/global mutable state.

## Terminology

| Term | Meaning |
| --- | --- |
| L | Canonical accumulated local interaction quaternion (x,y,z,w). |
| Delta | One normalized pointer/API orbit input, after control sensitivity/invertY. |
| Legacy state | CameraView without rotation; derive initial L from yaw/pitch. |
| Base pose | Current authored pose, or host pose at target+[0,0,10] with orientation [0,1,0,0]. |

## Requirements

- **CAM-R034** (MUST) Each valid `orbit(dx,dy)` MUST update rotation by
  `Lnext = normalize(L * Ry(-pi*dx) * Rx(-pi*dy))` in that order, so input
  acts in the current effective camera's local axes rather than rebuilding
  orientation from absolute Euler totals.
- **CAM-R035** (MUST) Host and scene camera interaction MUST permit arbitrary
  horizontal and vertical turns without pitch clamps or world-up resets;
  passing the poles MUST retain finite view matrices, continuous orientation
  and a constant eye-to-pivot radius for a fixed base pose when zoom is unchanged.
- **CAM-R036** (MUST) `CameraView.rotation`, when present, MUST be the
  authoritative unit interaction quaternion, and public snapshots MUST copy it
  independently. Legacy states without it MUST retain the fallback described
  below; default/reset state MUST keep the existing object shape and values.
- **CAM-R037** (MUST) Orbit MUST ignore a non-finite delta pair atomically and
  reduce finite full-turn input before trigonometric conversion, so extremely
  large finite deltas cannot introduce NaN/Infinity or unbounded counters.

## Grammar and Interface

No DSL or method changes. Add one optional field to the existing public type:

```ts
export interface CameraView {
  readonly rotation?: readonly [number, number, number, number];
  readonly yaw: number;
  readonly pitch: number;
  readonly distance: number;
  readonly target: readonly [number, number, number];
  readonly fov: number;
  readonly near: number;
  readonly far: number;
}
```

`getCamera()` returns an independent rotation tuple after interaction.
Default/reset omits rotation for exact existing default-object compatibility.
No new public export is required. SPEC-0100 documents this additive API change.

## Semantics

### Input accumulation

For a legacy state, initialize `L = Ry(yaw) * Rx(pitch)` using the previous
SPEC-0170 offset convention. For a state with rotation, use that quaternion
regardless of yaw/pitch. Normalize L before composition and the result after
each orbit call. Each event post-multiplies horizontal then vertical rotation;
event order matters. A vertical drag followed by a horizontal drag generally
differs from the same drags in the reverse order. Roll produced by these
rotations is retained.

Reduce each finite fractional delta modulo2 before multiplying by pi (two
canvas extents are a full turn). Continue updating yaw and pitch as wrapped
input-angle counters in [-pi,pi), with no pitch clamp. When rotation is present,
these counters are compatibility/diagnostic values, not an Euler decomposition
and not inputs to rendering. Never reconstruct L from them after accumulation.
There is no camera pole limit. Positive distance clamps remain unchanged.

### Rendering and persistence

Use SPEC-0170's composition with L replacing `Ry(yaw)*Rx(pitch)`:

```text
worldOffset = qBase * L * conjugate(qBase)
effectiveEye = pivot + zoom * rotate(worldOffset, baseEye - pivot)
effectiveOrientation = qBase * L
```

For a host-only camera, the base is target+[0,0,DEFAULT_DISTANCE] looking along
-Z with +Y up (qBase=[0,1,0,0]), and zoom is distance/DEFAULT_DISTANCE. This
reuses the same pose composition as authored cameras. Orientation-derived up
is used after interaction; fixed world +Y must not force a flip at the poles.

Legacy pure math inputs without rotation keep their previous host math;
their first orbit call initializes canonical L. The neutral default/reset
path still produces exact baseline frames. Scene inputs without rotation use
their previous Euler fallback. The canonical quaternion takes precedence even
if old counters have been modified in a copied state.

Rotation is view-owned and only input changes it. Zoom, compile, seek, pause,
playback, resize and capture preserve it; reset removes it and restores the
current authored/default view. The current camera/target track is sampled as
before. Geometry, tracks, lights, bones and STL do not change due to orbit;
PNG uses the effective pose and existing capture snapshots. These continue
to be governed/tested by CAM-R027–R033 and SPEC-0160.

## IR Mapping

Only host CameraView gains an optional tuple. Authored CameraPose and tracks
remain unchanged world-space evaluated outputs. Neither the quaternion state
nor pointer history enters SceneDef, CommandStream or GeometryBuffers. Existing
RenderFrame viewProjection/cameraPosition carry the effective pose to either
backend; no renderer ABI change.

## Errors and Edge Cases

Existing API-E001 lifecycle, CAM-E001 controls and CAM-E002 camera diagnostics
remain. A supplied rotation must contain four finite values with norm greater than1e-12 (SPEC0570);
frame construction/orbit rejects an invalid rotation with CAM-E002 rather than
inventing identity. Non-finite deltas leave valid state unchanged. Finite huge
fractional deltas are reduced modulo2 before multiplying by pi; legacy
angle inputs are radians and are reduced modulo2pi before conversion. Default/reset has no rotation tuple to preserve exact
compatibility. Quaternion signs q/-q represent the same orientation; tests
compare poses or sign-invariant orientation, not a forced hemisphere.

## Acceptance Criteria

```gherkin
Given an unrotated scene camera
When a vertical quarter turn is followed by a horizontal quarter turn
Then the latter rotates around the now-rotated camera up axis
And reversing the two inputs produces a different pose

Given either a host or authored camera with a nonzero target
When repeated vertical drags cross 90,180,270 and360 degrees
Then the view remains finite and continues through each pole
And full turns return to the original pose within rounding tolerance

Given thousands of mixed drags followed by zoom seek resize and capture
When snapshots and exports are compared
Then rotation remains unit and radius is preserved apart from requested zoom
And modifying a returned quaternion cannot affect the live view
And reset returns the exact authored/default frame at current time
```

## Test Plan

| Requirement | Test |
| --- | --- |
| CAM-R034 | `test/conformance/camera/quaternion-orbit.test.ts` — `[CAM-R034] composes noncommuting drags in current view axes` |
| CAM-R035 | Same file — `[CAM-R035] crosses poles repeatedly with finite continuous host and scene frames` |
| CAM-R036 | Same file — `[CAM-R036] snapshots canonical rotation, rejects invalid quaternions and preserves legacy/default/reset compatibility` |
| CAM-R037 | Same file — `[CAM-R037] handles nonfinite and extreme finite input without corrupting orientation` |

Retain CAM-R027–R033 tests for seek/reset/zoom/view-only/PNG/invertY behavior,
and amend only the old pole-clamping tests to the newly approved unrestricted
contract, with stronger pose/radius/stability assertions. Extend the real
dual-backend mouse test with mixed drag order and repeated vertical turns for
both a scene camera and a host-only scene. No FPS timing gate.

TDD order: approve companion API/camera amendments; add failing quaternion
tests; implement shared state/pose composition; strengthen obsolete clamp
tests; run complete checks and wrapper browser tests; independent conformance
review; Implemented/Verified with traceability.

## Parity Notes

Restores the original viewer's important properties: quaternion accumulation
relative to the current view and unrestricted rotation. Retains v2's own
coordinate conventions, control sensitivities, invertY preference, explicit
time and target-based pivots. Legacy source stays read-only. SPEC0570 now
uses shared unit normalization for host interaction and DSL keyframe SLERP;
nonfinite and norm<=1e-12 inputs are rejected consistently.

## Open Questions

None blocking. Decisions: optional canonical rotation tuple, wrapped legacy
input counters, post-multiplied local yaw then pitch per event, no pitch limit,
shared host/scene composition, current-time reset and existing zoom limits.

## Changelog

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

- 2026-11-18 — Created for owner-requested current-view quaternion rotation
  and removal of the vertical rotation limit. Companion specs precede code.

- 2026-12-04 — SPEC0570 approved direction supersedes raw quaternion LERP:
  unit orientations, independent scale, SLERP, shared1e-12 validity threshold
  and normalization-on-consumption; schema and existing retention scope unchanged.
