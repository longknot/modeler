---
name: animation-timeline
description: Work on time, playback, and seeking. Use when implementing duration, play/pause, seek(t), progress callbacks, frame interpolation, or ensuring time-dependent deterministic output.
---

# Animation timeline

`spec/0070-animation.md` is `Verified`. Time is an explicit evaluator/API input;
the DSL has no implicit `t` parameter. Legacy repeat expressions and iterator
clauses drive keyframe tracks.

Owns `src/animation/`, `src/evaluator/` track collection, `spec/0070-animation.md`.

SPEC-0890. Forwarding rules keep driver keys and solve live connections after
sampling. Use the final guide range for retained bounds. Check live misses
before submission even if a clause emits no geometry.

SPEC-0900. Project after sampling the driver. Interpolate the complete pose of the nearest guide segment. Replay independently of previous seeks.

SPEC-0910. Sample a named track with its own connections before selecting a component. Copy only that field into an identity pose, then invert and apply suffix links. Check retained variation on the selected output and preserve live connection failures.

SPEC-1020. Timed cyclic reads wrap over N − 1 intervals. Scene-frame offsets and reversal compose before each read. Retain the binding clock for connection checks and bone replay. The scene timeline itself stays clamped.

SPEC-1030. Timed resamplings keep the closing key. Indexed placements skip that key only on geometrically closed resamplings. Preserve the source rate and cyclic policy on plain forwarding, subject to explicit rule overrides.

SPEC-1060. Live rotations and translations can start motion roots even at zero with no timeline. Bound translations across the full declared range and resample patches at the current time without rebuilding geometry.

SPEC-1070. Replay the retained transform program for a single untargeted live camera at the current time. Preserve ordinary target and multiframe track restrictions. Keep the optional host input scheduler independent of timeline playback.

## Model

- SPEC-0570 uses unit orientation, shortest-path SLERP and independent linear
  scalar scale. Normalize composition/input boundaries; reject invalid quaternion
  norms <=1e-12. Preserve the angular-motion proof for retained camera safety.
- A scene is a pure function of time: `evaluate(scene, params, rng, t)` -> draw
  commands. The timeline only advances `t`; the API samples a retained plan (SPEC-0160)
  or evaluates explicitly dynamic geometry under SPEC-0820.
- `seek(t)` must produce exactly the same output as reaching `t` via playback.
- Retained uniform/bone playback must not expand grammar, build geometry, scan
  mesh arrays or upload unchanged geometry. Frame operations and sampling are
  shared with the reference evaluator. SPEC-0820 makes rigid the default retention
  contract. Only explicit dynamic partitions may rebuild. Preserve rigid CPU/GPU
  geometry in mixed raster scenes. Respect `ANIM-E003` for varying profiles,
  `ANIM-E005` for unsupported rigid retention and `ANIM-E006` for missing
  mixed-part support.
- `duration` bounds playback. Seeking clamps to `[0, duration]`; strict wrap
  modes are not implemented.
- Progress callbacks receive `(current, total)` in seconds and fire only on
  meaningful changes.
- A track is a rule used by `:`/`*`; `FRAME` captures keyframes. Its rate is the
  rule `fps`, else scene `fps`, else `24`, constant for the track.
- Track collection processes the track rule's iterator clauses and nested rule
  invocations; non-`FRAME` drawables are ignored. Recursive cycles and runaway
  depth fail with `EVAL-E003`.

- SPEC-0870 adds `rule PATH fps 24 spline { FRAME(0){} FRAME(1){x 1} }`.
  Each key is independent from the same incoming transform. Bake cubic Hermite
  positions and sign-aligned normalized quaternion curves at the collecting
  track rate. Preserve ordinary sampling and use all generated frames for `*`.

- SPEC-0880: `* ~T` and `: ~T` invert poses without reversing time. Invert
  after interpolation for timed attachments and only at consumed indices for
  discrete use. Reject noninvertible scales with ANIM-E007. Bound reciprocal
  scale and transformed position during retained analysis.

## Rules

- Use the injected `Scheduler`. No direct `requestAnimationFrame` or `Date.now()`
  inside pure modules; the API host adapter owns the default scheduler.
- No floating accumulation of time; derive `t` from timestamps to avoid drift.
- Clamp/validate `seek` inputs; reject non-finite values with `ANIM-E002`.
- Keep `duration <= 0` an `ANIM-E001` error for timeline creation.

## Tests

- `seek` determinism: playback-to-t vs direct-seek snapshots match.
- Pause/resume does not alter the timeline.
- Progress callback sequence test with a fake clock.
- Titles tagged `[ANIM-RNNN]`.

## Checklist

- [ ] Clock/scheduler injected, frame loop in host layer only.
- [ ] Seek determinism test present.
- [ ] Out-of-range and wrap behavior specified.
