---
id: SPEC-0360
title: Modular Rollercoaster Samples
status: Superseded
owners: [core]
created: 2026-11-30
updated: 2026-12-14
---

# SPEC-0360 — Modular Rollercoaster Samples

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

A procedural open rollercoaster assembled from reusable continuation pieces.

## Motivation

Demonstrate practical rule chaining, compound rails and synchronized POV playback.

## Goals and Non-goals

One common course, observer/car and POV samples. No engine changes, physics,
collision solver, closed circuit or manufacturing/watertightness guarantees.

## Terminology

Piece: sixteen centerline steps of0.5 units; four equal groups, each ending with
one rectangular crossbar. Nominal length8. Rail centers x=+/-0.8, radius0.085.

## Requirements

- **RND-R096** (MUST) The wrapper MUST offer rollercoaster.mdg and
  rollercoaster-pov.mdg via selector and direct URL, without font/external assets.
  Both MUST share identical procedural course/piece rule bodies; only camera,
  target and startshape directives and introductory comments MAY differ.
  Reusable STRAIGHT, LEFT, RIGHT, UP, DOWN, LEFT_UP, RIGHT_UP, LEFT_DOWN and
  RIGHT_DOWN MUST exist. Single-axis pieces MUST turn22.5 degrees; combined pieces
  MUST apply the corresponding yaw and pitch increments in authored order.
  BANK_LEFT/BANK_RIGHT MUST add roll22.5 degrees. Each piece MUST emit16 adjoining
  rail segments using two closed12-point circular contours and exactly4 capped
  rectangular ties below the rails (rail bottom y=-.085; tie top y=-.085).
  Course MUST contain at least40 pieces, all nine primary types and banking,
  connected by explicit continuations, with a lift, drop, turns, hills and slalom.
- **RND-R097** (MUST) Course geometry and centerline FRAME captures MUST come from
  the same piece traversal. At every step camera poses MUST coincide with rail
  endpoint poses before eye offset. RIDE MUST sample COURSE at24fps and offset
  the camera y=.8,z=-.4 in its local frame, preserving pitch/yaw/roll, with no
  look-at target. Observer sample MUST show an animated car attached to COURSE
  and an overview camera. POV MUST hide that car. Duration MUST cover the finite
  course; endpoint sampling MUST clamp without pretending the open course loops.
  Seek0 after seek at an intermediate time MUST reproduce geometry and camera.
- **RND-R098** (MUST) Both samples MUST compile to finite nonempty geometry. The observer sample
  MUST expose the whole default course in a useful overview. Native browser
  witnesses MUST cover both view selections, direct POV URL, and distinct POV
  views at separated playback times. README MUST explain piece dimensions,
  four-tie placement, angle/composition, view selection/playback and open endpoints.

## Grammar and Interface

Existing commands, continuation syntax, profiles and FRAME tracks; no API changes.

## Semantics

COURSE starts with FRAME {y4}, captured at t0, followed by exactly one FRAME per
step. Frame i is rail endpoint i at time i/24. The authored48-piece course has
768 steps and duration32. Signed full-piece yaw: LEFT=-22.5, RIGHT=+22.5;
pitch: UP=-22.5, DOWN=+22.5; roll: BANK_LEFT=-22.5, BANK_RIGHT=+22.5.
For step half-increments hY/hX/hZ (piece angles divided by32), exact order is
ry hY, rx hX, rz hZ, z .5, rz hZ, rx hX, ry hY. Zero components may be omitted.

Each step advances a centerline FRAME, then an isolated helper reconstructs the
previous frame and sweeps the rails forward to the new frame. A no-op transform
restores the parent continuation context after rail/tie helpers without capturing
extra camera frames. Combined increments use symmetric half-turn transforms
around each forward step. Ties occur after samples4/8/12/16, avoiding duplicate
bars at adjoining piece entrances. Bars touch rail undersides geometrically;
parts are not welded. Rails are uncapped at the two course ends. Piece boundaries
preserve sampled endpoint poses; curvature changes may be abrupt. Uniform
sampling gives constant approximate centerline speed, without gravity simulation.

## IR Mapping

Existing compound RAILS and rectangular TIE/CAR profiles; existing segments,
FRAME tracks, camera and lights. No baked centerline coordinate tables.

## Errors and Edge Cases

Do not assert course closure or collision freedom. Preview/export use ordinary
geometry and seek diagnostics. Host orbit interaction may offset the ride camera.

## Acceptance Criteria

Given either rollercoaster view
When compiled
Then every rail segment joins its predecessor and every piece has four ties.

Given the POV view
When seeking to two separated course times
Then eye positions differ while seek0 reproduces the initial view.

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R096 | ../webapp/test/conformance/geometry/rollercoaster.test.ts — modular piece counts, rail continuity and shared source |
| RND-R097 | rollercoaster.test.ts — rail/camera correspondence, car and deterministic seek |
| RND-R098 | rollercoaster.test.ts — finite geometry; webapp/test/browser.test.mjs — native observer/POV, seek and URL |

## Parity Notes

Inspired by legacy rollercoaster, authored independently using v2 semantics.
No legacy edits, @ preprocessing, recursive camera track or variable step fps.

## Open Questions

None for the open demonstration. Circuit closure and collision analysis deferred.

## Changelog

- 2026-11-30 — Approved under ADR-0009 after self-review against authoring,
  geometry and animation checklists. Independent review requested before coding.

- 2026-11-30 — Resolved independent coaster_review blockers: signed symmetric
  step order, entrance frame/index/time and observer-only framing explicit.

- 2026-11-30 — Implemented and Verified after independent coaster_review
  conformance approval.48 pieces,768 twin-rail segments,192 ties; independent
  max joint position gap2.85e-14 and quaternion gap5.99e-16. Four tagged CPU tests
  cover every piece/count/angle, tie station placement, rail continuity, shared
  rules, camera correspondence, car movement, clamping and deterministic seek.
  Full npm run check passes869 tests/16 optional skips,222 passing files/all builds.
  Final focused suite and typecheck pass after tighter framing/placement checks.
  Native Chrome158 NVIDIA/Pascal fallback=false passes observer/POV selection,
  separated seek images and direct POV URL. Final overview camera and fill light
  adjusted after visual inspection; all views visually inspected and wrapper built.
  Evidence /tmp/coaster-check.log, /tmp/coaster-tests.log, /tmp/coaster-types.log,
  /tmp/coaster-web-build.log, /tmp/coaster-browser.log and
  /tmp/rollercoaster-{observer,pov-start,pov-8}-native.png. No engine changes.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
