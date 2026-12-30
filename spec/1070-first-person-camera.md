---
id: SPEC-1070
title: Live camera, field of view and first-person controls
status: Verified
owners: [core]
created: 2026-12-25
updated: 2026-12-30
---

# SPEC-1070 — Live camera, field of view and first-person controls

## Summary

Extend SPEC-1060 to an untargeted single camera frame and a vertical lens angle. Provide an optional host input helper.

## Motivation

Walking through a station should preserve world coordinates, static geometry, light positions and native shadow caches. The host should be able to change its lens without modifying a renderer.

## Goals and Non-goals

Keep ordinary camera animation and orbit composition. Leave collision policy, physics, HUD and key bindings in saved documents outside the engine.

## Terminology

Heading and pitch are author degrees for local ry followed by rx. Camera forward is local +Z, pitch increases downward. The lens is vertical field of view.

## Requirements

- **CAM-R042** (MUST) A single untargeted camera with the shape below MUST accept live translation and rotation operands, replay at the current time, preserve orbit composition, use no geometry bindings for the camera, and reject unsupported live camera uses.
- **LANG-R035** (MUST) The fov directive MUST lower to validated optional lens data and bind ordinary and live numeric operands in degrees.
- **API-R051** (MUST) ModelerView MUST expose setFov and getLiveParams with the precedence, lifetime and output behavior below.
- **CAM-R043** (MUST) The root attachFirstPersonControls helper MUST integrate bounded movement, turning, sprint, easing, look and optional collision resolution through a single live patch per active tick.
- **CAM-R044** (MUST) The helper MUST handle focus, optional pointer lock, release, cancellation, detach and invalid configuration as specified below.

## Grammar and Interface

    fov 70
    param live float X = 0 [-100,100]
    param live float Z = 0 [-100,100]
    param live float Heading = 180 [-180,180]
    param live float Pitch = 0 [-85,85]
    camerarule PLAYER
    rule PLAYER { FRAME { x $X y 1.6 z $Z ry $Heading rx $Pitch } }

fov consumes one numeric literal or parameter reference. Last valid declaration wins. Supported range is 1 through 179 degrees inclusive, including both endpoints of any live range. This range avoids singular and numerically unstable projections. Ignore the angle directive for this setting.

ModelerView.setFov(degrees: number): void. ModelerView.getLiveParams(): Readonly<Record<string, LiveValue>>. SPEC-1060 adds quaternion tuples. The first-person controller still binds bounded floats only.
Root attachFirstPersonControls(view: ModelerView, canvas: HTMLCanvasElement, options?: FirstPersonControlsOptions): () => void.
All options optional. speed (2.5 authored units/s), turnSpeed (90 degrees/s), sprintMultiplier (1.8), acceleration (16 inverse seconds) and lookSensitivity (.18 degrees per CSS pixel) are positive finite numbers. eyeHeight is finite. mouseLook is boolean (true) and enables drag and optional pointer lock. pointerLock is boolean (false). scheduler uses the public Scheduler interface and defaults to the canvas window animation scheduler. keyboardTarget defaults to canvas and accepts Window or HTMLElement. bindings can remap x,z,heading,pitch,y to parameter names. The defaults are X,Z,Heading,Pitch,Y. resolveMove(from: Vec3, proposed: Vec3): Vec3 returns a finite world position, subject to declared ranges. onMove(values: Readonly<Record<string,number>>): void receives successful patches.

## Semantics

Allow live operands on the evaluated camera rule when it has one definition, no iterators, spline, cyclic mode or target, and its body consists of optional leading transforms and exactly one final ordinary FRAME with a transform-only body. This exception is local to camera collection. Retain PARAM-E005 for other collected tracks, target rules and profiles including when the same rule is reused there. Preserve all remaining SPEC-1060 restrictions. Supersede its single-camera rejection case and keep negative coverage for multi-key cameras.

Use the effective fov in projection, pan, getCamera (still radians), playback, aspect changes and PNG export. Default 40 degrees. setFov takes precedence over authored static or live fov until resetCamera or the next successful compile, including the first successful compile after a precompile override. Host degrees must also be finite in [1,179]. Reset clears interaction offsets and restores the current authored lens. A change redraws an available compiled scene immediately without evaluation, uploads of resident geometry, timeline changes or progress. getLiveParams returns a detached map of all current compiled live values including defaults, independent of staged compile overrides. Empty without a compiled scene.

Require distinct bounded live float controls X,Z,Heading,Pitch. Heading covers [-180,180], Pitch overlaps [-89,89]. If Y is declared or explicitly mapped, require a distinct bounded live float. Apply an explicit eyeHeight once on attach within Y bounds when bound. Without Y use eyeHeight or 1.6 for callback height and omit Y from patches. Read current live values at each tick. Forward follows (sin heading, cos heading) in XZ, right follows (-cos heading, sin heading). Up/W and down/S walk, left/A and right/D turn with right decreasing heading, Q/E strafe, Shift sprints. Normalize diagonal walking and wrap headings into [-180,180). Clamp pitch to the intersection and positions to their ranges. Ease velocities toward input with exponential response. Cap elapsed time per tick at 75 ms and use substeps up to 1/60 s. Collision resolution runs per moving substep. On an invalid result or exception from resolveMove cancel movement and discard the whole pending tick before throwing. The onMove observer runs after commit. Its exceptions stop movement and leave the submitted pose intact. Stop requesting frames at rest. Ignore modified keyboard shortcuts (Ctrl, Alt, Meta) and editable targets.

With mouseLook enabled, primary drag right looks right and drag down looks down. Pointer lock is requested only on a primary gesture when opted in. Use relative motion when locked and allow drag if unavailable or denied. Make the canvas focusable on attach, focus on pointer down, suppress owned input defaults, clear held state and cancel work on blur, hidden document or lost lock. Detach is idempotent and restores tabindex and touch-action, releases owned capture/lock and removes listeners. Hosts detach before disposal or changing models.

## IR Mapping

SceneDef v1 Settings gains optional fov in degrees and fovParam (nonempty string paired with fov for live references). Omit absent fields. Retain the existing Transform.live structure on camera operands. No command stream or renderer ABI change.

## Errors and Edge Cases

Use LANG-E013 for lens range errors, standard binding diagnostics for invalid references and IR-E002 for invalid field combinations (IR-E003 nonfinite). Invalid host lens uses API-E004. Disposed view methods use API-E001. Helper configuration and invalid collision results throw CameraError CAM-E001. Invalid patches follow SPEC-1060.

## Acceptance Criteria

- Given a static deck, when the live camera moves, then only its effective pose changes and world exports remain identical.
- Given a live lens, when the host overrides then resets it, then the current authored lens drives preview and PNG again.
- Given a held key or captured pointer, when sampling and detaching, then movement respects bounds and collision responses and subsequent events have no effect.

## Test Plan

Implement lens lowering, camera recording, view methods, then the helper. Tests in test/conformance/camera/first-person.test.ts.

| Requirement | Tagged case |
| --- | --- |
| CAM-R042 | retained live camera and unsupported contexts |
| LANG-R035 | lens binding and IR round trips |
| API-R051 | lens precedence, export, current values and lifecycle |
| CAM-R043 | scheduled motion, drag and collision |
| CAM-R044 | focus, lock, blur, invalid configuration and detach |

## Parity Notes

New author and host controls independent of the legacy orbit UI.

## Open Questions

None.

## Changelog

- 2026-12-30 — Align parameter types with the approved live quaternion extension in SPEC-1060.

- 2026-12-25 — Drafted the camera exception, projection and host helper.
- 2026-12-25 — Approved under ADR-0009 after independent review and self-review. The opt-in contracts, lifecycle, diagnostics and tagged acceptance tests are explicit and preserve existing defaults.
- 2026-12-25 — Implemented the reviewed contract and tagged conformance tests.
- 2026-12-25 — Verified after independent conformance review and npm run check. The Halcyon browser walkthrough exercised the camera, lens, input lifecycle and collisions. A 503-frame replay kept one geometry upload. Clarified the distinction between pre-commit collision failures and the onMove observer.
