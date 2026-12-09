# 0012 — Scene camera model: quaternion pose with optional target and fov

- **Status:** Accepted
- **Date:** 2026-11-15
- **Deciders:** core, owner
- **Related specs:** `spec/0110-camera-and-interaction.md`,
  `spec/0100-public-api.md`, future camera-rule spec
- **Related ADRs:** `0010-pass-local-evaluation-state.md`,
  `0011-auxiliary-rule-drawable-semantics.md`

## Context

The original modeler camera is a free rigid pose: `Pos` plus a `Dir`/`Conj`
quaternion. It has no explicit target; the camera looks along its local forward
axis. The v2 host camera is instead an orbit camera (`yaw`, `pitch`, `distance`,
`target`), which cannot represent arbitrary roll or a free pose.

We want a scene camera that follows the original model, reuses the same
quaternion transform logic as shapes, and can later support an optional target
and an independent fov.

## Decision

1. **The scene camera is a free pose.** The base representation is:
   ```ts
   interface SceneCameraPose {
     readonly position: Vec3;
     readonly orientation: Quat;
   }
   ```
   The view matrix is derived from the inverse pose, not from yaw/pitch/distance.

2. **Reuse shape quaternion logic.** `camerarule` frames use the same transform
   composition (`rx`/`ry`/`rz`, quaternion multiplication, local-frame
   transforms) as geometry. Yaw, pitch, and roll are represented by the resulting
   quaternion.

3. **Target and fov are additive extensions.** The base pose has neither:
   - an optional target supplies a look-at point;
   - fov belongs to projection and is separate from the pose/frame.
   Their exact semantics are decided in the camera-rule specification.

4. **Do not force the scene camera into `CameraView`.** The existing orbit
   `CameraView` remains the host interaction model. A scene camera may produce an
   effective view matrix without converting to yaw/pitch/distance/target.

5. **Mouse and pointer integration is deferred.** This ADR does not change
   `spec/0110` or its verified orbit behavior. The camera-rule spec may define
   the scene camera independently first; host-orbit precedence, mouse rotation,
   wheel behavior, and `resetCamera` interaction are follow-up decisions.

6. **Camera evaluation follows auxiliary-pass rules.** The future `camerarule`
   uses pass-local state (`ADR-0010`) and the auxiliary drawable semantics of
   `ADR-0011`, sampled at the evaluator `t` with tracks.

7. **Coordinate conventions must be explicit.** The camera local forward/up
   axes, handedness, and the mapping from pose orientation to view matrix remain
   to be specified in the camera-rule spec.

## Alternatives considered

- **Scene camera as orbit parameters.** Reuses `CameraView`, but loses roll and
  arbitrary pose and makes pose-to-orbit conversion ambiguous. Rejected.
- **Replace `CameraView` with a pose.** Single type, but breaks the verified
  host orbit surface and makes orbit/zoom semantics ambiguous. Rejected.
- **Require a target from the start.** Target is useful but not necessary;
  legacy `camerarule` is pose-only. Rejected.
- **Keep fov inside the camera frame.** Mixes projection with the turtle frame
  and prevents a clean variable/animatable fov. Rejected.

## Consequences

**Positive**

- Preserves the original free-pose camera model and roll.
- Reuses one quaternion implementation for shapes and cameras.
- Keeps host orbit behavior stable while scene cameras are designed.
- Leaves room for optional target and animated fov without changing the base.

**Negative**

- Two camera concepts exist until precedence is specified: host orbit and scene
  pose.
- The public API may need an additive scene-camera surface later.
- Camera coordinate conventions must be documented carefully.

## Follow-ups

- Decide target semantics: target rule position only vs orientation, and how it
  combines with pose orientation/up.
- Decide whether target presence or a global mode enables look-at.
- Decide fov ownership, animation, and host-camera interaction.
- Decide host-orbit and mouse precedence later; do not change `0110` yet.
- Create the camera-rule spec and tagged tests.

## 2026-11-18 amendment — Scene camera interaction

SPEC-0170 resolves the deferred host-orbit precedence after independent spec
review and ADR-0009 approval for the owner's requested mouse rotation. Retain
host CameraView as the interaction/projection state. Compose local yaw/pitch
with the current authored pose, rotating its eye about CameraPose.target (or
host target without a declared look-at) and applying relative distance scaling.
Reset clears offsets at the current scene time. This preserves roll, animated
camera/target sampling, host-only behavior and view-only geometry/export scope.
One shared sceneCameraFrame path serves both renderers; the wrapper attaches
and detaches the existing controls on its current canvas. Fov animation remains
outside this amendment. Earlier deferral notes above describe the initial state.
