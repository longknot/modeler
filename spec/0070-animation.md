---
id: SPEC-0070
title: Animation and Timeline
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-12-25
---

# SPEC-0070 — Animation and Timeline

## Summary

[SPEC-1060](1060-live-pose-parameters.md) — Sample live pose operands alongside timeline tracks.

[SPEC-1030](1030-track-resampling.md) — Read all resampled keys for playback, including the closing interval.

[SPEC-1020](1020-local-sampling.md) — Read cyclic tracks over N − 1 intervals while the scene timeline still clamps.

SPEC0820 supersedes implicit rigid/whole-scene CPU fallback allowances below.
Only explicit dynamic constructions may rebuild geometry; unsupported rigid
retention returns ANIM-E005. Mixed raster scenes use optional uploadParts;
incapable backends return ANIM-E006. Preserve prior source/output guarantees
under explicit dynamic where the approved authoring contract now requires it.

Defines keyframe tracks and playback semantics: per-track constant rates,
`FRAME` capture, sampling at `t`, `duration`, play/pause, `seek(t)`, progress
callbacks, and the invariant that a scene is a deterministic function of time.
The source language remains context-free: time is an evaluator/API input, never
an implicit DSL variable.

[SPEC-0160](0160-retained-animation-and-bones.md) defines the retained
execution layer for these tracks, including hierarchical bones and a CPU
deformation fallback. It preserves this spec's sampling semantics. The execution and timeline layers are Verified independently.

## Motivation

Legacy evaluates scenes over time with a mutable timer and global frame state.
We make time an explicit input so seeking and playback agree exactly.

## Goals and Non-goals

**Goals**

- Keyframe tracks generated from rule evaluation and composed with iterator
  clauses.
- Per-track constant rate; no implicit `t` in the DSL.
- `seek(t)` reproduces playback-to-`t` output exactly.
- Injected clock/scheduler; no wall-clock in pure modules.
- Well-defined progress callbacks.

**Non-goals**

- Property/tween authoring outside the DSL; rules emit the keyframes.
- Frame-rate smoothing or interpolation beyond the specified sampling.
- Blended GPU skinning. Single-bone rigid animation and retained track sampling
  are defined by SPEC-0160; this spec continues to own sampling and timeline math.

## Terminology

| Term | Meaning |
| --- | --- |
| `t` | Scene time in seconds. |
| Duration | Total time span of the scene in seconds. |
| Scheduler | Injected source of frame ticks/timestamps. |
| Track | A rule used for keyframes; each has a constant rate. |
| Keyframe | A `FRAME` snapshot captured while evaluating a track rule. |

## Requirements

- **ANIM-R001** (MUST) Scene evaluation MUST be a pure function of
  `(scene, params, seed, t)`; the timeline only supplies `t`.
- **ANIM-R002** (MUST) `seek(t)` MUST produce byte-identical output to reaching
  `t` through playback.
- **ANIM-R003** (MUST) The timeline MUST use an injected clock/scheduler and MUST
  NOT call `Date.now()` or `requestAnimationFrame` in engine modules.
- **ANIM-R004** (MUST) Progress callbacks MUST report `(current, total)` and MUST
  NOT alter evaluation.
- **ANIM-R005** (MUST) A scheduled tick MUST NOT move scene time backwards.
  Pause and resume SHOULD preserve the timeline mapping. Derive `t` from
  timestamps without accumulating deltas.
- **ANIM-R006** (MUST) A track rule MUST capture each `FRAME` in evaluation
  order, processing its own iterator clauses and nested rule invocations while
  ignoring non-`FRAME` drawables. Its rate is the rule `fps`, otherwise
  `settings.fps`, otherwise `24`; frame `i` occurs at `i / rate`. Rates are
  constant for the whole track.
- **ANIM-R007** (MUST) Sampling a track at `t` MUST clamp to the first/last
  frame and interpolate position, scale, color, and weight linearly, and
  orientation by shortest-path unit-quaternion SLERP (SPEC0570). The result MUST be a pure function of the track,
  `t`, and the evaluation seed/state.
- **ANIM-R008** (MUST) Track generation MUST stop at `settings.maxiter`
  (default `10000`). A track with no frames contributes no transform.
- **ANIM-R009** (MUST) `FRAME` MUST apply its body transforms to the current
  turtle frame, capture the resulting frame, and leave that frame current. It
  emits no geometry.

## Grammar and Interface

SPEC-0890. Sample the driver before solving a live connection. A simple forwarding rule preserves live sampling.

SPEC-0910 applies a component selector to the resolved pose at the current time or index.

SPEC-0880. Inverse attachments interpolate before inversion, including during retained replay. Reject singular inverses with ANIM-E007.

SPEC-0870 adds optional `readonly splineTimes?: readonly number[]` to spline Rules in AST and SceneDef. Timed FRAME poses are independent within these rules. Their expansion produces ordinary constant-rate samples for the existing runtime and API.

```ts
export interface Scheduler {
  now(): number;
  request(callback: (timestamp: number) => void): number;
  cancel(handle: number): void;
}

export interface Timeline {
  play(): void;
  pause(): void;
  seek(t: number): void;
  readonly playing: boolean;
  readonly time: number;
}
export interface TimelineDeps {
  scheduler: Scheduler;
  duration: number;
  onTick?: (t: number) => void;
  onProgress?: (current: number, total: number) => void;
}
export function createTimeline(deps: TimelineDeps): Timeline;
```

## Semantics

- A track is a rule used by `:`/`*` clauses. Track frames are captured by
  evaluating the rule, its iterator clauses, and nested rule invocations and
  recording each `FRAME` after its body transforms. Non-`FRAME` drawables are
  ignored entirely during track collection.
- Frame times are `i / rate`, where `rate` is constant for the selected rule.
- `t` is clamped to `[0, duration]`. With no duration, seeking is still allowed
  but playback cannot start.
- Seeking while paused updates `t` and requests one evaluation or retained-plan
  sample and render under SPEC-0160.
- Progress is emitted on meaningful time changes (`seek` and playback ticks),
  not duplicate ticks.
- A frame timestamp can predate the most recent play, resume or seek. Hold
  the last sample until the timestamp-derived time exceeds it. Do not shift
  the clock origin, resample or emit progress for a held tick. Explicit seeks
  can still go backwards and playing from the end still restarts at zero.
- Timeline callbacks are invoked from injected scheduler callbacks; the engine
  never reads wall-clock time.
- `onProgress` callback errors are caught and surfaced without stopping the
  timeline.

## IR Mapping

Supplies `t` to `evaluate()` (`spec/0040-evaluator.md`); produces no IR itself.

## Errors and Edge Cases

- `duration <= 0` → `ANIM-E001`.
- Non-finite `seek` value → `ANIM-E002`.
- Invalid track/frame quaternion (nonfinite or norm<=1e-12) → `ANIM-E004` (SPEC0570).
- Known varying profile consumed under rigid geometry mode → `ANIM-E003` (SPEC0550).
- Progress callback throwing MUST NOT break playback; the error is surfaced.
- A track with no `FRAME` contributes no transform (not an error).

## Acceptance Criteria

```gherkin
Given a scene and duration
When playback reaches t=5.0 and a fresh seek to 5.0 is compared
Then both CommandStreams are identical

Given a paused timeline
When seek(2.0) is called
Then time is 2.0 and exactly one render is requested

Given playback resumed at 2 seconds
When a frame timestamp predates resume by 100 ms and the next follows it by 50 ms
Then the first tick holds 2 without callbacks and the second samples 2.05

Given a track with frames at 0, 1/30, and 2/30
When it is sampled at 0.05
Then the result interpolates between the second and third frames

Given `rule R fps 30 { FRAME { x 1 } }`
When frames are collected
Then their timestamps are 0, 1/30, and 2/30
```

## Test Plan

| Requirement | Test |
| --- | --- |
| ANIM-R001 | `test/conformance/animation/timeline.test.ts` — `[ANIM-R001] ...` |
| ANIM-R002 | `test/conformance/animation/seek-determinism.test.ts` — `[ANIM-R002] ...` |
| ANIM-R003 | `test/conformance/animation/timeline.test.ts` — `[ANIM-R003] ...` |
| ANIM-R004 | `test/conformance/animation/timeline.test.ts` — `[ANIM-R004] ...` |
| ANIM-R005 | `test/conformance/animation/timeline.test.ts` — pause, resume, stale frame timestamps, backwards seek and replay |
| ANIM-R006 | `test/conformance/animation/tracks.test.ts` — `[ANIM-R006] ...` |
| ANIM-R007 | `test/conformance/animation/tracks.test.ts` — `[ANIM-R007] ...` |
| ANIM-R008 | `test/conformance/animation/tracks.test.ts` — `[ANIM-R008] ...` |
| ANIM-R009 | `test/conformance/animation/tracks.test.ts` — `[ANIM-R009] ...` |

## Parity Notes

Legacy ties time to a global timer; the injected scheduler is an intentional
testability/divergence.

## Open Questions

- Wrap/repeat modes from `wrapmode` and their interaction with `seek`.
- Whether progress is reported in time units or normalized `[0,1]`.

## Changelog

- 2026-12-25 — SPEC-1060. Sample live pose operands alongside timeline tracks.

- 2026-12-23 — SPEC-1030. Read all resampled keys for playback, including the closing interval.

- 2026-12-23 — SPEC-1020. Read cyclic tracks over N − 1 intervals while the scene timeline still clamps.

- 2026-12-21 — Verified after independent conformance review, six timeline tests, both check suites and native Chrome playback. Knots advanced from 12.55 to 12.56 seconds on the first changed frame after the rebuild.

- 2026-12-21 — Implemented the scheduled tick floor. The regression test reproduced the 2.0 to 1.9 second jump before the fix and now verifies both sampling and progress.

- 2026-12-21 — Approved under ADR-0009 after independent and self-review. Holding stale ticks protects the restored frame and preserves explicit seeks and clock-based sampling.

- 2026-12-21 — Proposed forward-only scheduled ticks after a Knots parameter rebuild. Chrome delivered a frame timestamp 124 ms before resume, briefly moving the timeline backwards.

- 2026-12-18 — Support component selection on iterator operands under SPEC-0910.

- 2026-12-17 — Extend track composition with distance constraints under SPEC-0890.

- 2026-12-17 — Extend track composition with inverse clauses under SPEC-0880.

- 2026-12-17 — Extend rules with optional timed spline tracks under SPEC-0870, keeping ordinary FRAME and playback unchanged.

- 2026-11-18 — SPEC-0160 execution layer Verified with shared track sampling,
  frame composition and camera resolution. Component-wise interpolation and
  timeline behavior remain unchanged; direct seek and playback pose/export
  determinism pass the new retained conformance cases.

- 2026-11-18 — Companion clarification for SPEC-0160 implementation: retained
  track/frame sampling may replace procedural reevaluation; the non-goal is
  blended skinning, not the existing single-bone raster ABI. All interpolation,
  timing and reference-evaluation requirements remain unchanged.

- 2026-11-18 — Linked the planned SPEC-0160 retained/bone execution extension.
  No current sampling requirement, interpolation or implementation claim changed.

- 2026-11-18 — SPEC-0150 clarifies that sampled track position composes using
  incoming caller scale before sampled scale is applied.

- 2026-11-15 — Un-deferred for keyframe tracks and playback. Added
  `ANIM-R006`–`ANIM-R009` for per-track constant rates, sampling, `maxiter`, and
  `FRAME` capture;   timeline gains an injected `Scheduler` and `onTick` hook. Verified with
  tagged timeline and track suites; `npm run check` is green.
- 2026-11-15 — Set to `Deferred`; v1 evaluator is static at `t = 0` (ADR-0005).
- 2026-11-15 — Created.

## Rule animation mode foundation

SPEC0550 adds optional rigid/dynamic rule metadata and a rigid root default.
Dynamic geometry owners preserve animated-profile CPU deformation. Untagged or
explicit rigid owners consuming known varying profiles return ANIM-E003;
profile-only tagging is insufficient. Other conservative eligibility fallbacks
remain. This supersedes unconditional unannotated profile-deformation acceptance.

- 2026-12-04 — SPEC0550 approved foundation: rule-header mode after fps,
  optional animationMode in AST/IR, inherited dynamic/explicit rigid reset,
  whole-scene CPU routing and animated-profile consumer diagnostics. Existing
  API signatures/IR version unchanged; broader rigid mesh retention deferred.

- 2026-12-04 — SPEC0570 approved direction supersedes raw quaternion LERP:
  unit orientations, independent scale, SLERP, shared1e-12 validity threshold
  and normalization-on-consumption; schema and existing retention scope unchanged.

- 2026-12-13 — Owner-approved SPEC0820 supersession recorded before implementation: strict retained/default geometry, explicit dynamic partitions and optional backend part submission replace contrary fallback allowances. Stable existing requirement IDs and reference-output evidence remain; new behavior/tests are traced in0820.
