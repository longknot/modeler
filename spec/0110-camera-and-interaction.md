---
id: SPEC-0110
title: Camera and Orbit Interaction
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-12-25
---

# SPEC-0110 — Camera and Orbit Interaction

## Summary

SPEC-1070 — Extend camera interaction with first-person controls and a host lens override.

SPEC-0420 extends this contract with right-drag pan and optional CameraView.pan.

Defines a view-only orbit camera and the pointer/wheel interaction that produces
the `viewProjection` and `cameraPosition` consumed by the renderer. Mouse drag
orbits, wheel zoom (including trackpad pinch gestures delivered as wheel events)
changes distance, and a reset restores defaults. The scene, evaluation, geometry,
and STL output are unaffected.

## Motivation

The legacy viewer rotates the scene with the mouse using two quaternion states
and a wheel accumulator. Before this spec the public API rendered with a fixed
identity frame, so a host had no supported way to move the camera. This spec
restores interactive viewing behind a documented API.

## Goals and Non-goals

**Goals**

- A pure, deterministic camera state with documented defaults and limits.
- Pointer and wheel interaction that works for mouse, pen, and touch.
- Camera use in on-screen rendering and PNG capture; STL stays camera-independent.
- An optional library-provided `attachOrbitControls` helper.

**Non-goals**

- Zoom-to-cursor or inertial damping; pan is specified in SPEC-0420.
- Exact legacy dual-quaternion conventions; SPEC-0180 defines current-view orbit.
- Scene/scene-graph rotation; only the camera moves.
- Animation/playback; camera changes are immediate.

## Terminology

| Term | Meaning |
| --- | --- |
| Orbit camera | View state with quaternion interaction, distance and target (SPEC-0180); yaw/pitch provide legacy fallback/counters. |
| Yaw | Wrapped horizontal input counter; initial fallback angle without rotation. |
| Pitch | Wrapped vertical input counter without a pole clamp; fallback angle without rotation. |
| Distance | Host-only radial eye-to-target distance; scene cameras use its ratio to the default under SPEC-0170. |
| ViewProjection | `perspective * lookAt`, passed to `RenderFrame`. |
| CameraPosition | Eye position passed to `RenderFrame`. |

## Requirements

- **CAM-R001** (MUST) The camera MUST be view-only: changing it MUST NOT alter
  the `SceneDef`, evaluation, geometry buffers, or STL export.
- **CAM-R002** (MUST) Camera state MUST include `yaw`, `pitch`, `distance`,
  `target`, `fov`, `near`, and `far`, plus optional canonical `rotation` under
  SPEC-0180. Both angle counters wrap; rotation has no pole limit. Distance
  remains clamped to a positive range.
- **CAM-R003** (MUST) Orbit pointer gestures MUST orbit: horizontal deltas change yaw,
  vertical deltas change pitch, deltas are normalised by canvas size, and both
  counters wrap. Canonical rotation accumulates in current local axes without
  a pitch clamp under SPEC-0180. `orbit(dx, dy)` takes fractional canvas-extent
  deltas; `attachOrbitControls` converts pointer pixel deltas to fractions.
- **CAM-R004** (MUST) Wheel zoom MUST change distance multiplicatively within
  the configured limits and MUST prevent page scrolling while the interaction is
  active. Trackpad pinch gestures delivered as wheel events are covered; a
  two-finger touch pinch is MAY (`CAM-R010`).
- **CAM-R005** (MUST) `resetCamera` MUST restore the documented defaults.
- **CAM-R006** (MUST) When no scene camera rule is present, the host camera MUST
  produce the `viewProjection` and `cameraPosition` used by both on-screen
  rendering and `exportPNG`; `exportSTL` MUST ignore the camera. When a scene
  `camerarule` is present, SPEC-0120 supplies the base pose and SPEC-0170
  composes the host interaction offsets into those values.
- **CAM-R007** (MUST) The projection aspect ratio MUST follow the canvas backing
  size (DPR-aware) and update on `ModelerView.resize(width, height, dpr?)`
  without changing yaw, pitch, or distance. With an injected backend, where no
  canvas is available, `resize` supplies the size and the default aspect is `1`.
- **CAM-R008** (MUST) The library MUST provide `attachOrbitControls(view,
  canvas, options?)` using Pointer Events, pointer capture, and
  `touch-action: none`; it MUST return an idempotent detach function.
- **CAM-R009** (MUST) Camera methods and `resize` after `dispose`, and input after
  detach, MUST NOT corrupt state or throw untyped errors. Lifecycle calls after
  disposal throw the typed `API-E001`; detached events are ignored.
- **CAM-R010** (SHOULD) v1 SHOULD support single-pointer orbit and wheel zoom;
  two-finger pinch zoom MAY be supported; pan is specified in SPEC-0420.

## Grammar and Interface

```ts
export type Vec3 = readonly [number, number, number];

export interface CameraView {
  readonly rotation?: readonly [number, number, number, number];
  readonly pan?: readonly [number, number, number];
  readonly yaw: number;      // wrapped input counter / legacy fallback
  readonly pitch: number;    // wrapped input counter / legacy fallback
  readonly distance: number;
  readonly target: Vec3;
  readonly fov: number;      // radians
  readonly near: number;
  readonly far: number;
}

export interface ModelerView {
  getCamera(): CameraView;
  orbit(dx: number, dy: number): void;
  pan(dx: number, dy: number): void;
  zoom(delta: number): void;
  resetCamera(): void;
  /**
   * Update the projection aspect and forward the size to an injected backend.
   * Invalid (non-finite or non-positive) dimensions are ignored.
   */
  resize(width: number, height: number, dpr?: number): void;
}

export interface OrbitControlsOptions {
  readonly invertY?: boolean; // default false; reverse vertical pointer deltas
  readonly orbitSensitivity?: number; // default Math.PI (radians per canvas extent)
  readonly zoomSensitivity?: number;  // default 0.001
  readonly minDistance?: number;
  readonly maxDistance?: number;
}

export class CameraError extends Error {
  readonly code: string; // "CAM-E001"
}

export function attachOrbitControls(
  view: ModelerView,
  canvas: HTMLCanvasElement,
  options?: OrbitControlsOptions,
): () => void;
```

`ModelerView` additions require an amendment to `spec/0100-public-api.md`; this
spec and that amendment are approved together. The root package export exposes
`CameraView`, `OrbitControlsOptions`, `CameraError`, and `attachOrbitControls`.

Defaults: `yaw = 0`, `pitch = 0`, `distance = 10`, `target = [0, 0, 0]`,
`fov = 40°`, `near = 0.01`, `far = 20000`, no interactive pitch limit,
distance range `[0.1, 10000]`. The distance range lies strictly inside
`(near, far)`, so a host-only target is not clipped at either distance limit. Authored
scene radii use relative scaling under SPEC-0170 and retain the host clip planes.

## Semantics

- For legacy states without rotation, eye position:
  `eye = target + distance * [cos(pitch)*sin(yaw), sin(pitch), cos(pitch)*cos(yaw)]`.
- Legacy view matrix uses `lookAt(eye, target, [0,1,0])`. Canonical quaternion
  states use orientation-derived up and shared pose composition (SPEC-0180),
  permitting poles and multiple turns without world-up resets.
- Projection: `perspective(fov, aspect, near, far)` with the standard OpenGL
  depth convention.
- `viewProjection = projection * view`; `cameraPosition = eye`.
- Orbit: `orbit(dx, dy)` treats `dx`/`dy` as fractions of one canvas extent and
  updates wrapped yaw/pitch counters while accumulating a unit quaternion in
  current camera axes under SPEC-0180; neither axis is clamped. `attachOrbitControls` divides pointer CSS-pixel deltas by
  the canvas CSS extent (falling back to the backing size) and scales by
  `options.orbitSensitivity / π` before calling `orbit`. The sign convention is
  fixed by acceptance tests: dragging right decreases yaw.
  With `invertY: true`, negate only the vertical fraction before calling orbit.
  Omitted/false/non-boolean invertY keeps the original mapping (SPEC-0170).
- Zoom: `zoom(delta)` applies
  `distance = clamp(distance * exp(delta), 0.1, 10000)`. Positive `delta`
  increases distance (zooms out). The helper computes
  `target = clamp(distance * exp(deltaY * zoomSensitivity), minDistance,
  maxDistance)` and then calls `view.zoom(Math.log(target / distance))`, so the
  result equals the clamped target (subject to the camera's own `[0.1, 10000]`
  range).
- Controls option normalization: `orbitSensitivity` defaults to `π` and
  `zoomSensitivity` to `0.001`; a non-finite or non-positive value uses the
  default. `minDistance`/`maxDistance` default to `0.1`/`10000`; non-finite or
  non-positive values use their defaults, inverted limits are swapped, and the
  effective limits are intersected with the camera range `[0.1, 10000]`.
  Oversized wheel/trackpad deltas are therefore clamped, never applied
  unboundedly.
- `resetCamera` restores every field, including `target`, to the defaults.
  `getCamera` returns a fresh copy, so callers cannot mutate view state.
- Camera changes (`orbit`, `zoom`, `resetCamera`, `resize`) request an immediate
  re-render when compiled geometry exists; there is no continuous loop.
  Re-rendering reuses the already uploaded buffers.
- Input is ignored for non-finite deltas. The helper ignores non-primary
  pointers and releases capture on pointer up/cancel.
- Aspect: with a host canvas, the frame uses
  `canvas.width / canvas.height` (the backing size, already DPR-scaled), or `1`
  while either dimension is zero. With an injected backend, the most recent
  `resize(width, height, dpr)` sets the aspect to `(width·dpr)/(height·dpr)` =
  `width/height`, defaulting to `1`. An omitted `dpr` is `1`. Aspect changes
  recompute only the projection; camera state is unchanged.
- `exportPNG(width, height)` uses `width / height` for its own frame so the
  exported image is not stretched. That aspect is per call: it does not mutate
  the camera or the aspect established by `resize`. After the capture settles,
  the view makes a best-effort re-render of the compiled geometry at the view
  aspect so the on-screen frame is restored; a restore failure is ignored.
  Invalid export dimensions are rejected before any frame with an invalid
  aspect is rendered.

## IR Mapping

The host orbit camera is not part of the IR. It is host/view state used to build
`RenderFrame.viewProjection` and `RenderFrame.cameraPosition` when no scene
camera rule is present. `SPEC-0120` may add an optional evaluated
`CommandStream.camera` pose; the host `CameraView` remains outside `SceneDef`,
`CommandStream`, and `GeometryBuffers`. STL export receives no camera data.

## Errors and Edge Cases

- `attachOrbitControls` validates the canvas by duck typing: a non-null object
  with function `addEventListener` and `removeEventListener` is accepted;
  anything else is `CameraError` `CAM-E001`. This works without a DOM global.
  `style`, `setPointerCapture`, and `releasePointerCapture` are used when
  present and are optional.
- Non-finite orbit/zoom deltas are ignored (no state change). Invalid control
  options use the documented defaults/clamping and do not throw.
- Distance is clamped. Angle counters wrap and quaternion interaction has no
  pitch limit (SPEC-0180).
- `resize` with a non-finite or non-positive width, height, or `dpr` is ignored
  (no state, aspect, or backend change), matching the renderer's sizing rule.
- `orbit`, `zoom`, `resetCamera`, `resize`, and `getCamera` after `dispose` →
  `ModelerError` `API-E001` (existing lifecycle rule). The controls helper
  catches `API-E001` raised by its own event handlers, so dispatching a pointer
  or wheel event against a disposed view cannot surface an uncaught error; the
  event is otherwise ignored.
- Detaching twice is idempotent; events after detach are not observed. Detach
  removes every listener, releases any captured pointer, and restores the prior
  `touch-action`.
- A zero-sized canvas yields aspect `1` until the next resize.
- Multiple pointers: the first primary pointer is used for orbit; additional
  pointers are ignored in v1 (two-finger pinch MAY be added later).
- `compile` preserves the current camera; it does not reset camera state or the
  aspect established by `resize`.

## Acceptance Criteria

```gherkin
Given a view and a sized canvas
When the pointer drags right
Then yaw decreases and a re-render is requested

Given repeated pointer drags up or down
When the camera crosses its poles
Then rotation continues without clamping and view matrices remain finite

Given a wheel event
When it is handled by attachOrbitControls
Then distance changes within limits and the page does not scroll

Given a non-default camera
When resetCamera is called
Then yaw, pitch, distance, and target return to the documented defaults

Given a canvas resize or a view.resize call
When the next frame renders
Then yaw, pitch, and distance are unchanged and only the projection aspect differs

Given a non-default camera
When exportPNG runs
Then the rendered frame uses the camera and the requested aspect
And exportSTL output is identical to the default-camera run
And the view aspect is restored after capture

Given a controls helper attached to a canvas
When the pointer drags right and the wheel turns
Then yaw decreases, distance changes within limits, wheel default is prevented,
and detach is idempotent and stops further input

Given a disposed view
When a camera method is called
Then ModelerError API-E001 is thrown
And dispatching an attached controls event does not surface an uncaught error
```

## Test Plan

| Requirement | Test |
| --- | --- |
| CAM-R001 | `test/conformance/camera/view-only.test.ts` — `[CAM-R001] ...` |
| CAM-R002 | `test/conformance/camera/state.test.ts` — `[CAM-R002] ...` |
| CAM-R003 | `test/conformance/camera/orbit.test.ts` — `[CAM-R003] ...` |
| CAM-R004 | `test/conformance/camera/zoom.test.ts` — `[CAM-R004] ...` |
| CAM-R005 | `test/conformance/camera/reset.test.ts` — `[CAM-R005] ...` |
| CAM-R006 | `test/conformance/camera/render-export.test.ts` — `[CAM-R006] ...` |
| CAM-R007 | `test/conformance/camera/aspect.test.ts` — `[CAM-R007] ...` |
| CAM-R008 | `test/conformance/camera/controls.test.ts` — `[CAM-R008] ...` |
| CAM-R009 | `test/conformance/camera/lifecycle.test.ts` — `[CAM-R009] ...` |
| CAM-R010 | `test/conformance/camera/pointers.test.ts` — `[CAM-R010] ...` |

Playwright-driven controls tests are allowed; pure math tests must not require a
GPU.

## Parity Notes

Legacy uses two quaternion states (left drag vs other drag), applies the user
rotation in the projection path, and accumulates wheel input as a Z translation.
SPEC-0180 uses current-view quaternion accumulation with multiplicative
distance zoom, plus Pointer Events. The divergence is deliberate; an arcball or
legacy-compatible mode can be added later if needed.

## Open Questions

Resolved for v1; remaining ideas are deferred non-goals:

- Arcball sphere mapping remains deferred. SPEC-0180 defines deterministic
  incremental quaternion orbit.
- Right-drag pan: SPEC-0420. Middle-drag and zoom-to-cursor remain deferred.
- Two-finger pinch zoom: MAY; v1 implements single-pointer orbit and wheel
  zoom, and ignores additional pointers.
- `setCamera`: not exposed in v1. `getCamera` plus incremental `orbit`/`zoom`/
  `resetCamera` is the surface; `resize` supplies the aspect.
- Defaults are fixed above (`distance = 10`, `fov = 40°`, orbit sensitivity
  `π`, zoom sensitivity `0.001`).
- Camera members live in `0100` and this companion spec.

## Changelog

- 2026-12-25 — SPEC-1070 — Extend camera interaction with first-person controls and a host lens override.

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

- 2026-11-18 — Reopened and Approved for the controls-only invertY addition
  under ADR-0009 following independent spec review. Host defaults and direct
  camera methods are unchanged; verification follows the new option tests.

- 2026-11-18 — SPEC-0170 adds optional controls-only invertY, default false.
  The webapp opts in to the owner's vertical drag preference; direct camera
  updates and horizontal drag remain unchanged. Approval precedes implementation.

- 2026-11-18 — Linked SPEC-0170 scene-camera interaction precedence from
  CAM-R006; host-only orbit, zoom, input and projection behavior are unchanged.

- 2026-11-15 — Scoped `CAM-R006` and IR Mapping to the host camera when no
  `camerarule` exists; `SPEC-0120` now supplies the scene camera pose. No host
  camera behavior changed.

- 2026-11-15 — Implemented and Verified: `src/camera/` provides the camera math
  and controls, `ModelerView` exposes the camera methods, and the compile/PNG
  render paths use the camera frame. 30 tagged camera tests cover `CAM-R001`–
  `CAM-R010`; `npm run check` passes (119 files / 449 tests) and an independent
  `conformance-reviewer` returned PASS. `0100`'s camera defaults were reconciled
  with this spec.
- 2026-11-15 — Approved under ADR-0009 after self-review, an independent
  `spec-reviewer` round, and resolution of its blocking findings: added the
  `CAM` area (`0000`), made `CAM-R008` `MUST` to match `API-R018`, fixed
  `near`/`far` so the target is not clipped at the distance limits, defined the
  omitted-`dpr` default and controls option normalization, made the helper's
  canvas check duck-typed and DOM-free, and specified that `exportPNG`'s aspect
  is per call and restores the view aspect. Resolved the open questions (yaw/
  pitch, no pan/setCamera, wheel-only zoom gestures) and made the spec
  implementable: `orbit` takes fractional deltas, `resize` supplies the aspect
  for injected backends, and pointer capture/detach behavior plus `CAM-E001` are
  explicit. Approval rationale: unblocks interactive viewing without changing
  the IR, evaluator, geometry, or STL contract.
- 2026-11-15 — Promoted into the spec set as `In review`; approval depends on the
  `0100` amendment for the camera members.
- 2026-11-15 — Created as a Draft extending the public API with a view-only
  orbit camera and interaction helper.

- 2026-12-02 — Approved SPEC-0420 pan extension under ADR-0009 after self-review; existing orbit/zoom contracts retained.

- 2026-12-02 — SPEC-0420 pan amendment Implemented and Verified after independent reviews; full check897pass/19existing skips and actual webapp right-drag/PNG/reset regression pass.
