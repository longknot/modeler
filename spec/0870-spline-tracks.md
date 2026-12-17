---
id: SPEC-0870
title: Timed spline tracks
status: Verified
owners: [core]
created: 2026-12-17
updated: 2026-12-17
---

# Timed spline tracks

## Summary

Generate ordinary constant-rate track samples from sparse timed poses.

## Motivation

Author camera moves in seconds and reuse them as geometry iterators.

## Goals and Non-goals

Preserve retained playback and deterministic seeks. No new clock, path-length resampling, implicit closure, loop mode or changes to BLENDTO.

## Terminology

A key is an authored pose. A sample is a generated frame.

## Requirements

- **ANIM-R051** (MUST) Parse and lower the spline syntax below and reject invalid keys with located diagnostics.
- **ANIM-R052** (MUST) Preserve timed controls in validated, JSON-round-trippable SceneDef v1 rules.
- **ANIM-R053** (MUST) Expand absolute poses using the Hermite algorithm and sampling bounds below.
- **ANIM-R054** (MUST) Use the same sampled track for cameras, retained attachments, nested track calls and star iteration.

## Grammar and Interface

    spline_rule = "rule" ident [ "fps" numeric_value ] "spline" "{"
                  key key { key } "}" ;
    key = "FRAME" "(" signed ")" "{" { transform } "}" ;

FRAME is case insensitive. spline is contextual and lowercase. Timestamps are finite literal seconds, first zero, then strictly increasing. Standard transform parameters and angle units apply.

## Semantics

Each pose independently applies transforms in source order to the incoming frame of the spline invocation. A nested call appends samples in the collecting root track's rate (rule fps, scene fps, else 24), just like other child rules. It leaves the calling frame unchanged. As with FRAME-only helpers, ordinary geometry calls emit no shapes.

For final time T and rate r, produce indices 0 through max(1, ceil(T*r)) inclusive, sampling min(i/r,T) for interior indices and evaluating both endpoints directly. Snap products within 8 machine epsilons relative to a positive integer to it. Non-grid keys shape the curve, playback between generated frames follows SPEC-0070 and SPEC-0570. Use the existing track cache. Star iterates all samples including the last, colon follows time or existing paired index.

For position and unit quaternion components, use cubic Hermite on each interval. Align each quaternion sign to its preceding aligned key (negate for negative dot), then normalize the interpolated result. Endpoint derivatives are zero. Interior derivative at j is (value[j+1]-value[j-1])/(time[j+1]-time[j-1]). For interval length h, normalized time u, use basis (2u³-3u²+1, u³-2u²+u, -2u³+3u², u³-u²) on (left, h*leftDerivative, right, h*rightDerivative). Linear scale, colour and weight. No change to ordinary cumulative FRAME.

## IR Mapping

Optional readonly splineTimes number array on AST and IR Rule, aligned one-to-one with direct FRAME command items with transform-only bodies. No iterators, explicit animation mode or non-unit weight on spline rules. Existing track output, no new draw commands.

## Errors and Edge Cases

Use LANG-E013 for bad time order/start or insufficient keys, LANG-E009 for disallowed content/header, existing syntax diagnostics for malformed tokens. Reject invalid IR with IR-E002 (existing structural errors still apply). Fail with EVAL-E011 before expansion if sample count exceeds remaining maxiter or 1,000,000 per spline, including overflow. Reject non-finite computed frames with EVAL-E008 or invalid quaternion with ANIM-E004. Existing recursion and track limits apply.

## Acceptance Criteria

Given unequal key intervals, when sampling, then aligned key poses are reproduced and intermediate positions obey the specified slopes. Given a one-second spline at 4 fps, when iterated, then five placements include both endpoints. Given duplicate times or a corrupt IR time array, when parsed or validated, then a diagnostic is returned.

## Test Plan

Library test/conformance/animation/spline.test.ts covers ANIM-R051 syntax and spans, ANIM-R052 round trip and invalid arrays, ANIM-R053 numeric samples and bounds, ANIM-R054 camera, nested tracks, retained seek and iteration.

## Parity Notes

New timed authoring syntax independent of legacy BLENDTO geometry.

## Open Questions

None.

## Changelog

- 2026-12-17 — Proposed timed camera and geometry tracks.
- 2026-12-17 — Approved under ADR-0009 after self-review and independent review. Preserve endpoints even on time product underflow. Baking avoids changing retained bounds or playback.
- 2026-12-17 — Implemented ANIM-R051 through ANIM-R054 after independent conformance review. Timed keys lower to optional rule data and expand at track collection.
- 2026-12-17 — Verified with seven tagged tests, full library check and local Chromium WebGL2 renders. A separate Clockwork trial used 114 of the original 513 camera poses. At the original 16 Hz samples, maximum world position error was below 0.000451 and maximum orientation error below 0.098 degrees. This is measured example evidence only.
