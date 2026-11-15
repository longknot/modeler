---
id: SPEC-0070
title: Animation and Timeline
status: Deferred
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0070 — Animation and Timeline

## Summary

**Status: `Deferred` (ADR-0005).** Animation is postponed until after the
renderer milestone. In v1 the evaluator is static at `t = 0`; `duration` is
parsed but not interpreted.

When implemented, this spec defines playback semantics: `duration`, play/pause,
`seek(t)`, progress callbacks, and the invariant that a scene is a deterministic
function of time.

## Motivation

Legacy evaluates scenes over time with a mutable timer and global frame state.
We make time an explicit input so seeking and playback agree exactly.

## Goals and Non-goals

**Goals**

- `seek(t)` reproduces playback-to-`t` output exactly.
- Injected clock/scheduler; no wall-clock in pure modules.
- Well-defined progress callbacks.

**Non-goals**

- Implementing playback in v1 (deferred; ADR-0005).
- Property/tween animation; the scene defines its own time behavior.
- Frame-rate smoothing or interpolation policy beyond the spec.

## Terminology

| Term | Meaning |
| --- | --- |
| `t` | Scene time in the scene's duration units. |
| Duration | Total time span of the scene. |
| Scheduler | Injected source of frame ticks/timestamps. |

## Requirements

- **ANIM-R001** (MUST) Scene evaluation MUST be a pure function of
  `(scene, params, seed, t)`; the timeline only supplies `t`.
- **ANIM-R002** (MUST) `seek(t)` MUST produce byte-identical output to reaching
  `t` through playback.
- **ANIM-R003** (MUST) The timeline MUST use an injected clock/scheduler and MUST
  NOT call `Date.now()` or `requestAnimationFrame` in engine modules.
- **ANIM-R004** (MUST) Progress callbacks MUST report `(current, total)` and MUST
  NOT alter evaluation.
- **ANIM-R005** (SHOULD) Pause/resume SHOULD NOT change the timeline mapping; `t`
  SHOULD be derived from timestamps, not accumulated deltas.

## Grammar and Interface

```ts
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
  onProgress?: (current: number, total: number) => void;
}
export function createTimeline(deps: TimelineDeps): Timeline;
```

## Semantics

- `t` is clamped to `[0, duration]` unless a wrap mode is specified.
- Seeking while paused updates `t` and marks the scene dirty for one render.
- Progress is emitted on meaningful time changes, not every tick.

## IR Mapping

Supplies `t` to `evaluate()` (`spec/0040-evaluator.md`); produces no IR itself.

## Errors and Edge Cases

- `duration <= 0` → `ANIM-E001`.
- Non-finite `seek` value → `ANIM-E002`.
- Progress callback throwing MUST NOT break playback; the error is surfaced.

## Acceptance Criteria

```gherkin
Given a scene and duration
When playback reaches t=5.0 and a fresh seek to 5.0 is compared
Then both CommandStreams are identical

Given a paused timeline
When seek(2.0) is called
Then time is 2.0 and exactly one render is requested
```

## Test Plan

| Requirement | Test |
| --- | --- |
| ANIM-R001 | `test/conformance/animation/purity.test.ts` — `[ANIM-R001] ...` |
| ANIM-R002 | `test/conformance/animation/seek-determinism.test.ts` — `[ANIM-R002] ...` |
| ANIM-R003 | `test/conformance/animation/clock.test.ts` — `[ANIM-R003] ...` |
| ANIM-R004 | `test/conformance/animation/progress.test.ts` — `[ANIM-R004] ...` |
| ANIM-R005 | `test/conformance/animation/pause-resume.test.ts` — `[ANIM-R005] ...` |

## Parity Notes

Legacy ties time to a global timer; the injected scheduler is an intentional
testability/divergence.

## Open Questions

- Wrap/repeat modes from `wrapmode` and their interaction with `seek`.
- Whether progress is reported in time units or normalized `[0,1]`.

## Changelog

- 2026-11-15 — Set to `Deferred`; v1 evaluator is static at `t = 0` (ADR-0005).
- 2026-11-15 — Created.
