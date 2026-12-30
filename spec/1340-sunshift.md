---
id: SPEC-1340
title: Sunshift clockwork relay
status: Superseded
owners: [webapp]
created: 2026-12-29
updated: 2026-12-30
---

# SPEC-1340 — Sunshift clockwork relay

## Summary

Make First Light, the first playable Sunshift puzzle, a 3D showcase game with an editable mechanical scene.

## Motivation

Watching a real linkage miss a catch, correcting its timing and replaying the result makes Modeler's motion tools tangible.

## Goals and Non-goals

One eight-second level with two adjustable mechanisms, reversible inspection and a city sunrise. No additional levels, audio, persistent state, physics engine, deployment or new library API.

## Terminology

A catch transfers the sun between two carriers at a specified instant. A notch is one of eight discrete timing settings per adjustable carrier.

## Requirements

- **RND-R247** (MUST) Sunshift MUST determine both catches and the sun's position from animated MDG anchors under the sampling contract below.
- **RND-R248** (MUST) The game MUST implement the deterministic cycle, timing edits, pause, replay, reset and scrubbing rules below.
- **RND-R249** (MUST) The showcase MUST offer the playable level, accessible controls, editor navigation and lifecycle behavior below.

## Grammar and Interface

Register game `sunshift` under SPEC-1100/1290 with view `First Light`, local WebP preview and gallery sample `games/sunshift.scene.json`. Use the shared scene loader, WebGL2 Modeler view and named anchors from SPEC-1320. Use only bundled assets. MDG owns the visible crank-driven lift with fixed-length connecting rod, swinging pendulum, rotating receiver wheel, sun and city. Use a distance-constrained track for the lift, cyclic sampling for the swing and live rigid controls for placing the sun. The editor exposes the animated mechanism independently of host gameplay.

## Semantics

At 2 seconds compare `lift` and `pendulum`. At 6 seconds compare `pendulum` and `wheel`. Require exactly one of each at every sampled pose, with three finite world coordinates. A catch requires Euclidean distance at most 0.04 world units and all earlier catches. Sample those times exactly for each configuration, independent of display rate. Cache only for unchanged timings. At any time place the sun at the current pose of the lift until the first success, then the pendulum until the second success, then the wheel. Successful transfers apply at the instant of contact. The city lights up after the second catch, with victory at 8 seconds only if both succeeded. Rewinding restores the corresponding earlier lighting and ownership.

Start paused at 0, pendulum notch 6, wheel notch 3, normal speed. Each notch higher delays the pendulum by one second (8-second period) or wheel by half a second (4-second period). The shipped puzzle has exactly one winning pair, 4 and 5 respectively. Keep the decision geometric even when scene geometry changes. Adjustments stay within 1–8. Each edit pauses, invalidates the affected outcome and rewinds to the edited catch if already past it. Reset restores initial settings and time. The 0–8 second scrubber pauses, clamps and samples directly even beyond failed catches. Playback advances from elapsed time at 1× or ¼×. Changing speed preserves position and play/pause state. Stop at the first missed catch crossed, even on a delayed frame. Show which mechanism missed and whether its setting is early or late relative to the shipped solution. Correcting a miss updates the result immediately. Run at or past a miss retries from 0 for a failed lift transfer or 4 for a failed wheel transfer. Run at 8 always replays from 0 with current settings. Otherwise run resumes. Stop at 8. Ignore nonfinite time inputs and invalid notch edits.

Provide native keyboard and touch controls for run/pause, time, speed, both timings and reset. Show timing values, time, instructions and live outcome including victory. Provide visible focus, 44px minimum touch targets and no horizontal page overflow at 390px. Keep the full mechanism framed on desktop and phone, resize with the viewport, cap DPR at 2 and align any projected feedback to the rendered camera. Pause on hiding or leaving, keep the paused state across cached navigation, stop frame work and dispose the renderer on final page exit.

Provide a toggle for an angled inspection view, initially off and cleared by reset. Switching camera preserves the time, speed, settings and play/pause state. Both views keep the three carriers in frame.

## IR Mapping

Existing MDG motion tracks, parameters, materials and anchor snapshots. The playground owns the clock, timing choices, feedback, win state and links. To avoid recompilation, sample eight `phase` anchors in notch order. Each records the local Z rotation from the default swing to the requested swing. Apply the selected rotation as a live joint correction before sampling the three sockets. Reject a wrong count or nonfinite or zero-length Z rotation pair (quaternion z,w).

## Errors and Edge Cases

Bad anchors, scene loading, compilation or rendering failures stop play, disable game controls, dispose any view and show a visible error with showcase and editor links. Do not recover with guessed placements. For a miss at a nominally correct notch after scene edits, report a misalignment without a timing direction. Ignore async completion after final teardown.

## Acceptance Criteria

- Given all 64 shipped combinations, when sampling both catches, then only 4/5 completes the relay and repeats after out-of-order seeks.
- Given a run crossing a missed catch, when the timing is fixed there and resumed, then the sun changes hands and the next catch is evaluated. Scrubbing back undoes later transfers.
- Given a desktop or phone launch at either static mount, when playing, resetting or encountering missing anchors, then the appropriate controls, feedback and links remain accessible.

## Test Plan

Write isolated tests in playground `test/conformance/deployment/sunshift.test.ts` before implementing the corresponding units.

| Requirement | Test and task |
| --- | --- |
| RND-R247 | `[RND-R247] validates poses and transfers by distance` — read and sample anchors. Add all-pairs and rewind acceptance to `test/conformance/scene/gallery.test.ts` with the authored MDG. |
| RND-R248 | `[RND-R248] pauses at misses and rewinds the relay` — implement pure playback, edits, speed, scrubbing, replay and reset. |
| RND-R249 | `[RND-R249] registers First Light and its editor link` — register, build controls and lifecycle, generate previews and extend Pages smoke. |

Verify both full checks and workspace traceability, production Pages at both mounts, browser playthrough, phone, resize, keyboard and error navigation.

## Parity Notes

New playground experience. No legacy behavior changes.

## Open Questions

None.

## Changelog

- 2026-12-30 — Superseded by owner request to retire this game and its
  gallery sample in favor of Dustline (SPEC-1290). Retain the requirements
  and prior verification as history. Only this title's dedicated code,
  assets and acceptance cases retire. Shared game checks remain active.

- 2026-12-29 — Proposed the first playable level from the timing sketch. Keep motion and handoff positions in the editable model.
- 2026-12-29 — Approved under ADR-0009 after independent and authoring self-review. Exact contact times, ownership, failure cases and tagged evidence are specified. Clarified feedback for altered scenes at nominal settings.
- 2026-12-29 — After measuring approximately one second per full geometry rebuild, clarified the retained phase sampling design for RND-R247. The two catch times and positional test remain unchanged.
- 2026-12-29 — Added an inspection camera to RND-R249 so the depth of the moving parts can be inspected without losing a catch. Verify the toggle and reset in Pages and framing in gallery acceptance.
- 2026-12-29 — Implemented RND-R247–249 in the playground. The editable clockwork retains its geometry during dial changes. All 64 notch pairs, rewind, malformed poses, rod closure and both cameras passed tagged tests. Independent conformance review passed after extending the minimum touch size to the navigation links. Both full checks and workspace traceability passed.
- 2026-12-29 — Verified RND-R247–249 in Chromium 148 with SwiftShader. Confirmed both misses, live corrections, successful delivery, quarter-speed replay, reset, scrubbing, inspection, mobile touch, keyboard, cached navigation and missing-anchor errors. Pages tests passed at / and /modeler-playground/ with 166 manifests and 577 built URLs per mount. The local editor compiled the scene and linked back after refreshing Vite's dependency cache.
