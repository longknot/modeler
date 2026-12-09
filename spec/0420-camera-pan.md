---
id: SPEC-0420
title: Right Drag Camera Pan
status: Verified
owners: [core]
created: 2026-12-02
updated: 2026-12-02
---

# SPEC-0420 — Right Drag Camera Pan

## Summary

Add view-only screen-space panning to the library API and shared canvas controls.

## Motivation

Owner requests the legacy viewer's right-drag navigation affordance.

## Goals and Non-goals

Library and webapp right-drag pan, shared across renderer modes. No DSL changes,
zoom-to-cursor, touch gestures, inertia or VS Code bundle refresh in this scope.

## Terminology

Pan offset: optional CameraView.pan world-space translation, default absent.
Base pose: authored camera at current scene time, or existing host-only pose.

## Requirements

- **CAM-R038** (MUST) ModelerView MUST expose pan(dx,dy), taking fractional
  viewport extents with positive x right/positive y down. It MUST move camera
  and orbit pivot together so visible geometry follows the drag without changing
  rotation or zoom. For effective unit camera orientation q (local +Z forward),
  screenRight=rotate(q,[-1,0,0]), screenUp=rotate(q,[0,1,0]), and D is current
  zoomed base-eye-to-base-pivot distance. Let H=2*D*tan(fov/2). The incremental
  world offset MUST be -dx*aspect*H*screenRight + dy*H*screenUp. D=0 MUST produce
  no displacement. If either delta is nonfinite, or the resulting accumulated offset is
  nonfinite, the entire update MUST be ignored. Effective orientation MUST include authored roll
  and current quaternion orbit, including views beyond the poles.
- **CAM-R039** (MUST) CameraView.pan MUST be an optional finite 3-tuple. Default
  and reset MUST omit it. getCamera MUST deep-copy it. Pan MUST be added after
  existing orbit/zoom composition, persist across compile/seek/playback/resize
  and affect preview/PNG through the same shared frame. Orbit/zoom after pan
  MUST preserve the world pan offset. Panning already-uploaded scenes MUST
  perform no evaluation, geometry build or upload and leave STL/lights/bones
  unchanged. pan after dispose MUST throw API-E001. Malformed stored pan tuples
  (including sparse/nonfinite/wrong length) MUST throw CAM-E002 on snapshot/frame.
- **CAM-R040** (MUST) attachOrbitControls MUST capture primary-pointer button2
  drags as pan, button0/omitted as orbit, and ignore other buttons/pointers.
  Pointer mode MUST stay fixed until release/cancel/lost capture/detach.
  Pan deltas MUST use CSS width/height with existing backing-size fallbacks;
  invertY MUST continue to affect only orbit. The attached canvas MUST suppress
  contextmenu; detach MUST remove that listener, release capture and restore
  touch-action. Nonfinite coordinates MUST not poison the next finite move;
  capture failure MUST clear the gesture. Unrelated pointer releases MUST not
  cancel the active drag. Existing wheel/orbit/disposal behavior MUST remain.

## Grammar and Interface

```ts
interface CameraView { readonly pan?: readonly [number, number, number]; }
interface ModelerView { pan(dx: number, dy: number): void; }
```

No new public free functions, controls options or error codes. SPEC0100 owns the
public API amendment; SPEC0110/0170 delegate pan semantics here.

## Semantics

Keep pan in world coordinates: recomposition uses current base camera at each
seek, then adds the persistent pan to the effective eye. Orientation is unchanged,
so the effective pivot translates by the same amount. Neutral omitted pan keeps
existing frames exactly. Sensitivity tracks FOV, aspect and current zoomed radius.

## IR Mapping

No scene or geometry IR changes. Only host CameraView and RenderFrame change.

## Errors and Edge Cases

Disposed calls follow API-E001. Ignore invalid deltas/overflow atomically.
Degenerate D=0 pans do not move. Existing backend errors propagate as before.
Canvas context menu suppression lasts only while controls are attached.

## Acceptance Criteria

Given a host or authored camera, when dragging right/down with button2, then the
scene follows the pointer without orbiting. Given rotation/roll/zoom, when panning,
then displacement uses current screen axes and perspective scale. Given pan then
seek/capture/reset, then preview and PNG agree and reset restores authored view.

## Test Plan

| Requirement | Test |
| --- | --- |
| CAM-R038 | test/conformance/camera/pan.test.ts — projected displacement, aspect/zoom, rolled/authored/orbited camera, invalid/overflow/zero radius |
| CAM-R039 | same file — snapshots, persistence, no uploads/STL changes, PNG/reset/disposal, malformed tuples |
| CAM-R040 | same file — pointer routing/capture/contextmenu/nonfinite/lifecycle; actual webapp browser right drag/reset witness |

## Parity Notes

Legacy WebGLView.pas has a separate non-left quaternion navigation path. Restore
right-drag intent using explicit screen-space translation in the v2 camera model;
no exact legacy quaternion or pixel sensitivity equivalence is asserted.

## Open Questions

None.

## Changelog

- 2026-12-02 — Approved under ADR-0009 after spec-authoring checklist self-review:
  explicit screen axes/scaling, persistence, invalid input and testable lifecycle.
  Independent review requested before implementation. This extends earlier pan
  deferrals without changing existing orbit/zoom semantics.

- 2026-12-02 — Resolved independent review: either invalid delta ignores update atomically; companion gesture/deferral language corrected before implementation. Approval retained after self-review.

- 2026-12-02 — Independent spec_review approved after invalid-delta and companion
  scope corrections. Implemented and Verified after independent conformance review.
  Review found an intermediate-overflow guard rejecting a finite orthogonal pan
  after a huge offset; reordered subtraction/addition and added CAM-R038 regression.
  Final conformance verdict pass, all8 focused pan tests pass. Existing pointer
  ignore test now tests middle button; right button is positively covered by
  CAM-R040, with no assertion weakening. Full npm run check exits0:
  897 tests/19 existing optional skips,229 passing files, all builds/declarations.
  Trace390 IDs/384 covered with six prior Draft gaps. Webapp build passes.
  Actual SwiftShader Chromium right-drag/PNG/reset/left-orbit test passes1test,
  zero skips on final build; /tmp/pan-web.png visually inspected. Evidence
  /tmp/pan-final-check.log, /tmp/pan-focused-final.log,
  /tmp/pan-web-build.log, /tmp/pan-web-browser-final.log. No renderer shaders,
  DSL, legacy or extension bundle changes.
